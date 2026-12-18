// Persistence: what people write survives a restart.
import {
  startRuntime,
  expect,
} from "/home/user/oss-new/control/runtime/index.mjs";
import {
  addQuestion,
  createCategory,
  createGame,
  json,
  ownerOf,
  seedCategory,
} from "./helpers.mjs";

const runtime = await startRuntime();
try {
  const owner = await (await runtime.context("owner")).newPage();
  const categoryId = await createCategory(owner, {
    name: "Board Games",
    group: "Hobbies",
  });
  await addQuestion(owner, {
    text: "How many squares are on a chess board?",
    answer: "64",
    points: 200,
  });
  const db = await runtime.database();
  const ownerId = await ownerOf(db, "Board Games");
  for (const name of [
    "Rivers",
    "Inventions",
    "Pop Music",
    "Olympics",
    "Mountains",
    "Poetry",
  ]) {
    await seedCategory(db, { ownerId, name });
  }
  const gameId = await createGame(owner, {
    name: "Neighbourhood Quiz",
    teams: ["Maple Street", "Oak Avenue"],
    categories: [
      "Rivers",
      "Inventions",
      "Pop Music",
      "Olympics",
      "Mountains",
      "Poetry",
    ],
    seconds: 90,
  });
  await owner.getByTestId("cell-2-4").click();
  await owner.getByRole("button", { name: "Award to Maple Street" }).click();
  await expect(owner.getByTestId("score-0")).toHaveText("600");

  await runtime.restart();

  await owner.goto(`/categories/${categoryId}`);
  await expect(
    owner.getByRole("heading", { level: 1, name: "Board Games" }),
  ).toBeVisible();
  await expect(
    owner.getByTestId("question-row").filter({ hasText: "chess board" }),
  ).toBeVisible();
  await owner.goto(`/games/${gameId}`);
  await expect(owner.getByTestId("score-0")).toHaveText("600");
  await expect(owner.getByTestId("cell-2-4")).toBeDisabled();
  await expect(owner.getByTestId("team-1")).toHaveAttribute(
    "data-turn",
    "true",
  );
  const game = (
    await json(await runtime.fetch(`/api/games/${gameId}`, { role: "owner" }))
  ).game;
  expect(game.timerSeconds).toBe(90);
  expect(game.teams.map((t) => t.score)).toEqual([600, 0]);
} finally {
  await runtime.close();
}
