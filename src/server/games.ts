import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { createGameInput } from "@/server/gameInput";
import { games, questions } from "@/db/schema";
import {
  apply,
  buildBoard,
  leaders,
  newState,
  RuleError,
  type Action,
  type Candidate,
  type GameState,
} from "@/server/board";
import { NotFoundError, pickableCategories } from "@/server/categories";
import type { Actor } from "@/server/users";

export { createGameInput };
export const gameIdInput = z.object({ id: z.string().uuid() }).strict();

export interface GameView {
  id: string;
  name: string;
  status: "active" | "finished";
  createdAt: number;
  state: GameState;
  winners: string[];
}

function view(row: typeof games.$inferSelect): GameView {
  const state = JSON.parse(row.state) as GameState;
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    createdAt: row.createdAt,
    state,
    winners: row.status === "finished" ? leaders(state.teams) : [],
  };
}

/** Question ids already on any of this person's boards. */
async function playedBy(ownerId: string): Promise<Set<string>> {
  const rows = await db
    .select({ state: games.state })
    .from(games)
    .where(eq(games.ownerId, ownerId));
  const played = new Set<string>();
  for (const row of rows) {
    for (const cell of (JSON.parse(row.state) as GameState).cells)
      played.add(cell.questionId);
  }
  return played;
}

export async function createGame(
  actor: Actor,
  input: z.infer<typeof createGameInput>,
) {
  const allowed = new Map(
    (await pickableCategories(actor)).map((c) => [c.id, c]),
  );
  const picked = input.categoryIds.map((id) => {
    const category = allowed.get(id);
    if (!category) throw new RuleError("One of the categories can't be used");
    return category;
  });
  const pool = await db
    .select({
      id: questions.id,
      categoryId: questions.categoryId,
      text: questions.text,
      answer: questions.answer,
      points: questions.points,
    })
    .from(questions)
    .where(inArray(questions.categoryId, input.categoryIds));
  const columns = picked.map((c) => ({ categoryId: c.id, name: c.name }));
  const cells = buildBoard(
    picked.map((c) => ({
      categoryId: c.id,
      name: c.name,
      questions: pool.filter((q) => q.categoryId === c.id),
    })),
    await playedBy(actor.id),
  );
  const state = newState({
    teams: input.teams,
    lifelines: input.lifelines,
    timerSeconds: input.timerSeconds,
    columns,
    cells,
  });
  const [row] = await db
    .insert(games)
    .values({
      id: crypto.randomUUID(),
      ownerId: actor.id,
      name: input.name,
      state: JSON.stringify(state),
    })
    .returning({ id: games.id });
  return row!;
}

export async function listGames(actor: Actor): Promise<GameView[]> {
  const rows = await db
    .select()
    .from(games)
    .where(eq(games.ownerId, actor.id))
    .orderBy(desc(games.createdAt), desc(games.id));
  return rows.map(view);
}

export async function getGame(
  actor: Actor,
  id: string,
): Promise<GameView | null> {
  const [row] = await db
    .select()
    .from(games)
    .where(and(eq(games.id, id), eq(games.ownerId, actor.id)));
  return row ? view(row) : null;
}

export async function deleteGame(actor: Actor, id: string): Promise<boolean> {
  const deleted = await db
    .delete(games)
    .where(and(eq(games.id, id), eq(games.ownerId, actor.id)))
    .returning({ id: games.id });
  return deleted.length > 0;
}

/** A question for the switch lifeline: unplayed by this host first, never one on this board. */
async function replacementFor(
  ownerId: string,
  state: GameState,
  cellIndex: number,
): Promise<Candidate | null> {
  const cell = state.cells[cellIndex]!;
  if (!cell.categoryId) return null;
  const pool = await db
    .select({
      id: questions.id,
      text: questions.text,
      answer: questions.answer,
      points: questions.points,
    })
    .from(questions)
    .where(
      and(
        eq(questions.categoryId, cell.categoryId),
        eq(questions.points, cell.points),
      ),
    );
  const onBoard = new Set(state.cells.map((c) => c.questionId));
  const played = await playedBy(ownerId);
  const options = pool.filter((q) => !onBoard.has(q.id));
  const fresh = options.filter((q) => !played.has(q.id));
  const from = fresh.length ? fresh : options;
  return from[Math.floor(Math.random() * from.length)] ?? null;
}

/** Applies one host action and saves it; refuses if the game changed meanwhile. */
export async function act(
  actor: Actor,
  id: string,
  action: Action,
): Promise<GameView> {
  const [row] = await db
    .select()
    .from(games)
    .where(and(eq(games.id, id), eq(games.ownerId, actor.id)));
  if (!row) throw new NotFoundError("Game not found");
  if (row.status === "finished") throw new RuleError("This game is over");
  const current = JSON.parse(row.state) as GameState;
  let candidate: Candidate | null = null;
  if (action.type === "switch" && current.open) {
    candidate = await replacementFor(actor.id, current, current.open.cell);
  }
  const { state, finished } = apply(
    current,
    action,
    Date.now(),
    () => candidate,
  );
  const [saved] = await db
    .update(games)
    .set({
      state: JSON.stringify(state),
      status: finished ? "finished" : "active",
      version: row.version + 1,
      updatedAt: Date.now(),
    })
    .where(
      and(
        eq(games.id, row.id),
        eq(games.ownerId, actor.id),
        eq(games.version, row.version),
      ),
    )
    .returning();
  if (!saved)
    throw new RuleError(
      "The game changed in another window. Reload to continue.",
    );
  return view(saved);
}

/** The JSON the API returns for a game. */
export function apiGame(game: GameView) {
  return {
    id: game.id,
    name: game.name,
    status: game.status,
    createdAt: new Date(game.createdAt).toISOString(),
    timerSeconds: game.state.timerSeconds,
    lifelines: game.state.lifelines,
    turn: game.state.teams[game.state.turn]?.name ?? null,
    teams: game.state.teams.map((t) => ({ name: t.name, score: t.score })),
    winners: game.winners,
    columns: game.state.columns.map((c) => ({ name: c.name })),
    cells: game.state.cells.map((c) => ({
      column: c.column,
      category: game.state.columns[c.column]?.name ?? "",
      points: c.points,
      questionId: c.questionId,
      question: c.question,
      answer: c.answer,
      used: c.used,
      awardedTo:
        c.awardedTo === null
          ? null
          : (game.state.teams[c.awardedTo]?.name ?? null),
      awarded: c.awarded,
    })),
  };
}
