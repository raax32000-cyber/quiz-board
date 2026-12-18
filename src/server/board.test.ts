import { describe, expect, it } from "vitest";
import {
  apply,
  buildBoard,
  draw,
  leaders,
  newState,
  type Candidate,
  type GameState,
} from "./board";
import { createGameInput } from "./gameInput";

const q = (id: string, points: number): Candidate => ({
  id,
  text: `Question ${id}`,
  answer: `Answer ${id}`,
  points,
});

function category(prefix: string, perValue = 2) {
  const questions: Candidate[] = [];
  for (const points of [200, 400, 600])
    for (let i = 0; i < perValue; i += 1)
      questions.push(q(`${prefix}-${points}-${i}`, points));
  return { categoryId: prefix, name: prefix.toUpperCase(), questions };
}

function game(teams = ["A", "B", "C"]): GameState {
  const columns = ["a", "b", "c", "d", "e", "f"].map((c) =>
    category(c, c === "a" ? 3 : 2),
  );
  return newState({
    teams,
    lifelines: ["double", "switch", "extend", "steal", "pit"],
    timerSeconds: 60,
    columns: columns.map(({ categoryId, name }) => ({ categoryId, name })),
    cells: buildBoard(columns, new Set()),
  });
}

describe("drawing questions", () => {
  it("prefers unplayed questions and reuses played ones when they run out", () => {
    const pool = [q("1", 200), q("2", 200), q("3", 200), q("4", 200)];
    const fresh = draw(pool, 2, new Set(["1", "2"]));
    expect(fresh.map((c) => c.id).sort()).toEqual(["3", "4"]);
    const mixed = draw(pool, 2, new Set(["1", "2", "3"]));
    expect(mixed.map((c) => c.id)).toContain("4");
    expect(mixed).toHaveLength(2);
  });

  it("builds 6 columns of 200, 200, 400, 400, 600, 600", () => {
    const state = game();
    expect(state.cells).toHaveLength(36);
    expect(
      state.cells.filter((c) => c.column === 0).map((c) => c.points),
    ).toEqual([200, 200, 400, 400, 600, 600]);
    expect(state.turn).toBe(0);
    expect(state.teams.every((t) => t.score === 0)).toBe(true);
  });
});

describe("hosting", () => {
  it("awards points, marks the cell used and passes the turn", () => {
    let { state } = apply(game(), { type: "open", cell: 2 }, 0);
    expect(state.open?.endsAt).toBe(60_000);
    ({ state } = apply(state, { type: "award", team: 1 }, 1));
    expect(state.teams[1]!.score).toBe(400);
    expect(state.cells[2]!.used).toBe(true);
    expect(state.turn).toBe(1);
    expect(() => apply(state, { type: "open", cell: 2 }, 2)).toThrow();
  });

  it("refuses an award with no open question", () => {
    expect(() => apply(game(), { type: "award", team: 0 }, 0)).toThrow(
      "Open a question first",
    );
  });

  it("doubles the next award and takes the pit from the target", () => {
    let { state } = apply(game(), { type: "double", team: 0 }, 0);
    ({ state } = apply(state, { type: "pit", team: 0, target: 2 }, 0));
    ({ state } = apply(state, { type: "open", cell: 0 }, 0));
    ({ state } = apply(state, { type: "award", team: 0 }, 0));
    expect(state.teams[0]!.score).toBe(400);
    expect(state.teams[2]!.score).toBe(-400);
    expect(state.teams[0]!.double).toBe(false);
  });

  it("lets only another team steal, and extends time by 30 seconds", () => {
    let { state } = apply(game(), { type: "open", cell: 0 }, 0);
    expect(() => apply(state, { type: "steal", team: 0 }, 0)).toThrow();
    expect(() => apply(state, { type: "extend", team: 1 }, 0)).toThrow();
    ({ state } = apply(state, { type: "extend", team: 0 }, 10_000));
    expect(state.open?.endsAt).toBe(90_000);
    ({ state } = apply(state, { type: "steal", team: 2 }, 0));
    expect(state.teams[2]!.score).toBe(200);
    expect(state.turn).toBe(1);
  });

  it("switches the open question for the replacement given", () => {
    let { state } = apply(game(), { type: "open", cell: 0 }, 0);
    ({ state } = apply(state, { type: "switch", team: 0 }, 0, () =>
      q("new", 200),
    ));
    expect(state.cells[0]!.questionId).toBe("new");
    expect(() =>
      apply(state, { type: "switch", team: 0 }, 0, () => q("x", 200)),
    ).toThrow();
  });

  it("finishes when every cell is used, and names the leaders", () => {
    let state = game(["A", "B"]);
    let finished = false;
    for (let i = 0; i < 36; i += 1) {
      ({ state } = apply(state, { type: "open", cell: i }, 0));
      ({ state, finished } = apply(
        state,
        { type: "award", team: i % 2 === 0 ? 0 : null },
        0,
      ));
    }
    expect(finished).toBe(true);
    expect(leaders(state.teams)).toEqual(["A"]);
    expect(
      leaders([
        { name: "A", score: 5 },
        { name: "B", score: 5 },
      ]),
    ).toEqual(["A", "B"]);
  });
});

describe("game setup input", () => {
  const ids = Array.from({ length: 6 }, () => crypto.randomUUID());
  const base = {
    name: "Quiz",
    teams: ["A", "B"],
    categoryIds: ids,
    lifelines: [],
    timerSeconds: 60,
  };
  it("accepts 15 to 180 seconds and 2 to 6 teams", () => {
    expect(createGameInput.safeParse(base).success).toBe(true);
    expect(
      createGameInput.safeParse({ ...base, timerSeconds: 14 }).success,
    ).toBe(false);
    expect(
      createGameInput.safeParse({ ...base, timerSeconds: 181 }).success,
    ).toBe(false);
    expect(createGameInput.safeParse({ ...base, teams: ["A"] }).success).toBe(
      false,
    );
    expect(
      createGameInput.safeParse({
        ...base,
        teams: ["1", "2", "3", "4", "5", "6", "7"],
      }).success,
    ).toBe(false);
    expect(
      createGameInput.safeParse({ ...base, categoryIds: ids.slice(0, 5) })
        .success,
    ).toBe(false);
  });
});
