// The game's rules, as pure functions over its saved state.
import { z } from "zod";

export const LIFELINES = [
  "double",
  "switch",
  "extend",
  "steal",
  "pit",
] as const;
export type Lifeline = (typeof LIFELINES)[number];
export const LIFELINE_NAMES: Record<Lifeline, string> = {
  double: "Double points",
  switch: "Switch question",
  extend: "Extend time",
  steal: "Steal",
  pit: "The pit",
};
export const EXTEND_SECONDS = 30;
export const ADJUST_STEP = 100;
export const TIMER = { min: 15, max: 180, default: 60 } as const;
export const TEAMS = { min: 2, max: 6 } as const;
export const COLUMNS = 6;
export const CELL_POINTS = [200, 200, 400, 400, 600, 600] as const;

export interface Team {
  name: string;
  score: number;
  used: Lifeline[];
  /** Double points is waiting for this team's next award. */
  double: boolean;
  /** The pit: the team whose score drops when this team next scores. */
  pitTarget: number | null;
}

export interface Cell {
  column: number;
  row: number;
  points: number;
  questionId: string;
  categoryId: string | null;
  question: string;
  answer: string;
  used: boolean;
  awardedTo: number | null;
  awarded: number;
}

export interface OpenQuestion {
  cell: number;
  endsAt: number;
  revealed: boolean;
}

export interface GameState {
  timerSeconds: number;
  lifelines: Lifeline[];
  turn: number;
  teams: Team[];
  columns: { categoryId: string; name: string }[];
  cells: Cell[];
  open: OpenQuestion | null;
}

export interface Candidate {
  id: string;
  text: string;
  answer: string;
  points: number;
}

export class RuleError extends Error {}

/** Shuffled copy (Fisher–Yates). */
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Picks `count` questions, unplayed ones first, then played ones when the
 * unplayed run out.
 */
export function draw(
  pool: readonly Candidate[],
  count: number,
  played: ReadonlySet<string>,
  random = Math.random,
): Candidate[] {
  const fresh = shuffle(
    pool.filter((q) => !played.has(q.id)),
    random,
  );
  const old = shuffle(
    pool.filter((q) => played.has(q.id)),
    random,
  );
  return [...fresh, ...old].slice(0, count);
}

export function buildBoard(
  columns: { categoryId: string; name: string; questions: Candidate[] }[],
  played: ReadonlySet<string>,
  random = Math.random,
): Cell[] {
  const cells: Cell[] = [];
  columns.forEach((column, columnIndex) => {
    for (const points of [200, 400, 600]) {
      const picked = draw(
        column.questions.filter((q) => q.points === points),
        2,
        played,
        random,
      );
      if (picked.length < 2)
        throw new RuleError(`${column.name} needs 2 questions at ${points}`);
      for (const q of picked) {
        cells.push({
          column: columnIndex,
          row: cells.filter((c) => c.column === columnIndex).length,
          points,
          questionId: q.id,
          categoryId: column.categoryId,
          question: q.text,
          answer: q.answer,
          used: false,
          awardedTo: null,
          awarded: 0,
        });
      }
    }
  });
  return cells;
}

export function newState(input: {
  teams: string[];
  lifelines: Lifeline[];
  timerSeconds: number;
  columns: { categoryId: string; name: string }[];
  cells: Cell[];
}): GameState {
  return {
    timerSeconds: input.timerSeconds,
    lifelines: LIFELINES.filter((l) => input.lifelines.includes(l)),
    turn: 0,
    teams: input.teams.map((name) => ({
      name,
      score: 0,
      used: [],
      double: false,
      pitTarget: null,
    })),
    columns: input.columns,
    cells: input.cells,
    open: null,
  };
}

const teamIndex = z
  .number()
  .int()
  .min(0)
  .max(TEAMS.max - 1);
export const actionSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("open"), cell: z.number().int().min(0).max(35) })
    .strict(),
  z.object({ type: z.literal("reveal") }).strict(),
  z.object({ type: z.literal("award"), team: teamIndex.nullable() }).strict(),
  z.object({ type: z.literal("double"), team: teamIndex }).strict(),
  z.object({ type: z.literal("switch"), team: teamIndex }).strict(),
  z.object({ type: z.literal("extend"), team: teamIndex }).strict(),
  z.object({ type: z.literal("steal"), team: teamIndex }).strict(),
  z
    .object({ type: z.literal("pit"), team: teamIndex, target: teamIndex })
    .strict(),
  z
    .object({
      type: z.literal("adjust"),
      team: teamIndex,
      delta: z.union([z.literal(ADJUST_STEP), z.literal(-ADJUST_STEP)]),
    })
    .strict(),
  z.object({ type: z.literal("end") }).strict(),
]);
export type Action = z.infer<typeof actionSchema>;

export function isOver(state: GameState): boolean {
  return state.cells.every((c) => c.used);
}

/** The team or teams with the top score. */
export function leaders(
  teams: readonly { name: string; score: number }[],
): string[] {
  const top = Math.max(...teams.map((t) => t.score));
  return teams.filter((t) => t.score === top).map((t) => t.name);
}

function team(state: GameState, index: number): Team {
  const found = state.teams[index];
  if (!found) throw new RuleError("No such team");
  return found;
}

function lifeline(state: GameState, index: number, kind: Lifeline): Team {
  const t = team(state, index);
  if (!state.lifelines.includes(kind))
    throw new RuleError("That lifeline is off for this game");
  if (t.used.includes(kind))
    throw new RuleError(`${t.name} already used ${LIFELINE_NAMES[kind]}`);
  return t;
}

function requireOpen(state: GameState): OpenQuestion {
  if (!state.open) throw new RuleError("Open a question first");
  return state.open;
}

/** Gives the open question's points to a team (or no one) and passes the turn. */
function settle(state: GameState, to: number | null) {
  const open = requireOpen(state);
  const cell = state.cells[open.cell]!;
  let awarded = 0;
  if (to !== null) {
    const winner = team(state, to);
    awarded = cell.points * (winner.double ? 2 : 1);
    winner.double = false;
    winner.score += awarded;
    if (winner.pitTarget !== null) {
      const victim = state.teams[winner.pitTarget];
      if (victim) victim.score -= awarded;
      winner.pitTarget = null;
    }
  }
  cell.used = true;
  cell.awardedTo = to;
  cell.awarded = awarded;
  state.open = null;
  state.turn = (state.turn + 1) % state.teams.length;
}

/**
 * Applies one host action to a copy of the state. `replacement` finds a
 * question for switch. Returns the new state and whether the game is over.
 */
export function apply(
  current: GameState,
  action: Action,
  now: number,
  replacement?: (cell: Cell, state: GameState) => Candidate | null,
): { state: GameState; finished: boolean } {
  const state: GameState = structuredClone(current);
  switch (action.type) {
    case "open": {
      if (state.open) throw new RuleError("Finish the open question first");
      const cell = state.cells[action.cell];
      if (!cell) throw new RuleError("No such question");
      if (cell.used) throw new RuleError("That question was already played");
      state.open = {
        cell: action.cell,
        endsAt: now + state.timerSeconds * 1000,
        revealed: false,
      };
      break;
    }
    case "reveal":
      requireOpen(state).revealed = true;
      break;
    case "award":
      settle(state, action.team);
      break;
    case "double": {
      const t = lifeline(state, action.team, "double");
      t.used.push("double");
      t.double = true;
      break;
    }
    case "pit": {
      const t = lifeline(state, action.team, "pit");
      if (action.target === action.team)
        throw new RuleError("Pick another team");
      team(state, action.target);
      t.used.push("pit");
      t.pitTarget = action.target;
      break;
    }
    case "extend": {
      const open = requireOpen(state);
      if (action.team !== state.turn)
        throw new RuleError("Only the team answering can extend time");
      const t = lifeline(state, action.team, "extend");
      t.used.push("extend");
      open.endsAt = Math.max(open.endsAt, now) + EXTEND_SECONDS * 1000;
      break;
    }
    case "switch": {
      const open = requireOpen(state);
      if (action.team !== state.turn)
        throw new RuleError("Only the team answering can switch the question");
      if (open.revealed) throw new RuleError("The answer is already showing");
      const t = lifeline(state, action.team, "switch");
      const cell = state.cells[open.cell]!;
      const next = replacement?.(cell, state) ?? null;
      if (!next)
        throw new RuleError(
          "No other question is left for this category and value",
        );
      t.used.push("switch");
      cell.questionId = next.id;
      cell.question = next.text;
      cell.answer = next.answer;
      open.endsAt = now + state.timerSeconds * 1000;
      break;
    }
    case "steal": {
      requireOpen(state);
      if (action.team === state.turn)
        throw new RuleError("A team can't steal on its own turn");
      const t = lifeline(state, action.team, "steal");
      t.used.push("steal");
      settle(state, action.team);
      break;
    }
    case "adjust":
      team(state, action.team).score += action.delta;
      break;
    case "end":
      state.open = null;
      return { state, finished: true };
  }
  return { state, finished: isOver(state) };
}
