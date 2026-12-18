// Behavior: every frozen feature's main path, in the browser and over the API.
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

const LIFELINES = [
  "Double points",
  "Switch question",
  "Extend time",
  "Steal",
  "The pit",
];
const seconds = (text) => {
  const [m, s] = text.trim().split(":").map(Number);
  return m * 60 + s;
};

const runtime = await startRuntime();
try {
  const owner = await (await runtime.context("owner")).newPage();

  // F001: categories and their questions.
  await owner.goto("/categories");
  await expect(
    owner.getByRole("heading", { level: 1, name: "Categories" }),
  ).toBeVisible();
  await runtime.assertBackLink(owner);
  await createCategory(owner, {
    name: "Capitals",
    description: "Name the capital city",
    group: "Geography",
  });
  await expect(owner.getByTestId("playable-status")).toHaveText(
    "Needs questions",
  );
  const capitals = [
    ["What is the capital of Australia?", "Canberra", 200],
    ["What is the capital of Canada?", "Ottawa", 200],
    ["What is the capital of Brazil?", "Brasília", 400],
    ["What is the capital of Turkey?", "Ankara", 400],
    ["What is the capital of Kazakhstan?", "Astana", 600],
    ["What is the capital of Myanmar?", "Naypyidaw", 600],
  ];
  for (const [text, answer, points] of capitals) {
    await addQuestion(owner, { text, answer, points });
  }
  await expect(owner.getByTestId("playable-status")).toHaveText("Playable");

  // Edit a question, delete one (no longer playable), add it back.
  const ottawa = owner
    .getByTestId("question-row")
    .filter({ hasText: "capital of Canada" });
  await ottawa.getByRole("button", { name: "Edit" }).click();
  const edit = owner.getByRole("dialog");
  await edit
    .getByLabel("Question")
    .fill("Which city is the capital of Canada?");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();
  await expect(
    owner
      .getByTestId("question-row")
      .filter({ hasText: "Which city is the capital of Canada?" }),
  ).toBeVisible();
  const myanmar = owner
    .getByTestId("question-row")
    .filter({ hasText: "Myanmar" });
  await myanmar.getByRole("button", { name: "Delete" }).click();
  await expect(myanmar).toHaveCount(0);
  await expect(owner.getByTestId("playable-status")).toHaveText(
    "Needs questions",
  );
  await addQuestion(owner, {
    text: "What is the capital of Mongolia?",
    answer: "Ulaanbaatar",
    points: 600,
  });
  await expect(owner.getByTestId("playable-status")).toHaveText("Playable");

  // Rename and share (the owner is an admin).
  await owner.getByLabel("Name").fill("World Capitals");
  await owner.getByRole("button", { name: "Save" }).click();
  await expect(
    owner.getByRole("heading", { level: 1, name: "World Capitals" }),
  ).toBeVisible();
  await owner.getByRole("switch", { name: "Shared with all members" }).click();
  await expect(
    owner.getByRole("switch", { name: "Shared with all members" }),
  ).toBeChecked();

  // A category to delete.
  await createCategory(owner, { name: "Scratch Pad" });
  await owner.getByRole("button", { name: "Delete category" }).click();
  await Promise.all([
    owner.waitForURL(/\/categories$/),
    owner.getByRole("dialog").getByRole("button", { name: "Delete" }).click(),
  ]);
  const rows = owner.getByTestId("category-row");
  await expect(rows.filter({ hasText: "World Capitals" })).toContainText(
    "Playable",
  );
  await expect(rows.filter({ hasText: "World Capitals" })).toContainText(
    "Shared",
  );
  await expect(rows.filter({ hasText: "Scratch Pad" })).toHaveCount(0);

  // Five more categories for the owner; Space Exploration has 4 questions per value.
  const db = await runtime.database();
  const ownerId = await ownerOf(db, "World Capitals");
  await seedCategory(db, {
    ownerId,
    name: "Space Exploration",
    group: "Science",
    perValue: 4,
  });
  for (const name of [
    "Classic Movies",
    "Football",
    "Famous Painters",
    "World Cuisine",
  ]) {
    await seedCategory(db, { ownerId, name, group: "Mixed" });
  }
  await seedCategory(db, { ownerId, name: "Almost Ready", perValue: 1 });
  const listed = await json(
    await runtime.fetch("/api/categories", { role: "owner" }),
  );
  const almost = listed.categories.find((c) => c.name === "Almost Ready");
  expect(almost.playable).toBe(false);
  expect(
    listed.categories.find((c) => c.name === "Space Exploration").playable,
  ).toBe(true);

  // A member sees the shared category in setup, then hides it.
  const member = await (await runtime.context("member")).newPage();
  await member.goto("/games/new");
  await expect(
    member.getByRole("checkbox", { name: "World Capitals", exact: true }),
  ).toBeVisible();
  await expect(
    member.getByRole("checkbox", { name: "Classic Movies", exact: true }),
  ).toHaveCount(0);
  await member.goto("/categories");
  const shared = member
    .getByTestId("shared-row")
    .filter({ hasText: "World Capitals" });
  await expect(shared).toBeVisible();
  await shared
    .getByRole("switch", { name: "Offer World Capitals in setup" })
    .click();
  await expect(shared.getByRole("switch")).not.toBeChecked();
  await member.goto("/games/new");
  await expect(
    member.getByRole("heading", { level: 1, name: "New game" }),
  ).toBeVisible();
  await expect(
    member.getByRole("checkbox", { name: "World Capitals", exact: true }),
  ).toHaveCount(0);

  // F002: game setup.
  const six = [
    "World Capitals",
    "Space Exploration",
    "Classic Movies",
    "Football",
    "Famous Painters",
    "World Cuisine",
  ];
  await owner.goto("/games/new");
  await expect(
    owner.getByRole("checkbox", { name: "Almost Ready", exact: true }),
  ).toHaveCount(0);
  const gameId = await createGame(owner, {
    name: "Family Quiz Night",
    teams: ["Quiz Wizards", "Brainstormers", "Night Owls"],
    categories: six,
    lifelines: LIFELINES,
    seconds: 45,
  });
  await expect(
    owner.getByRole("heading", { level: 1, name: "Family Quiz Night" }),
  ).toBeVisible();
  await expect(owner.locator('[data-testid^="cell-"]')).toHaveCount(36);
  for (const name of six)
    await expect(owner.getByTestId("board")).toContainText(name);
  for (let i = 0; i < 3; i += 1)
    await expect(owner.getByTestId(`score-${i}`)).toHaveText("0");
  await expect(owner.getByTestId("team-0")).toHaveAttribute(
    "data-turn",
    "true",
  );
  const firstBoard = (
    await json(await runtime.fetch(`/api/games/${gameId}`, { role: "owner" }))
  ).game;
  expect(firstBoard.timerSeconds).toBe(45);
  expect(firstBoard.columns.map((c) => c.name)).toEqual(six);
  for (let col = 0; col < 6; col += 1) {
    expect(
      firstBoard.cells.filter((c) => c.column === col).map((c) => c.points),
    ).toEqual([200, 200, 400, 400, 600, 600]);
  }

  // F003: hosting. Quiz Wizards' turn: extend, switch, reveal, award.
  const team = (i) => owner.getByTestId(`team-${i}`);
  await owner.getByTestId("cell-1-0").click();
  const open = owner.getByTestId("open-question");
  await expect(open).toContainText("200");
  const firstQuestion = await owner.getByTestId("question-text").innerText();
  const before = seconds(await owner.getByTestId("countdown").innerText());
  expect(before).toBeGreaterThan(35);
  expect(before).toBeLessThanOrEqual(45);
  await team(0).getByRole("button", { name: "Extend time" }).click();
  await expect
    .poll(async () => seconds(await owner.getByTestId("countdown").innerText()))
    .toBeGreaterThan(before + 20);
  await expect(
    team(0).getByRole("button", { name: "Extend time" }),
  ).toBeDisabled();
  await team(0).getByRole("button", { name: "Switch question" }).click();
  await expect(owner.getByTestId("question-text")).not.toHaveText(
    firstQuestion,
  );
  await expect(
    team(0).getByRole("button", { name: "Switch question" }),
  ).toBeDisabled();
  await owner.getByRole("button", { name: "Show answer" }).click();
  await expect(owner.getByTestId("answer-text")).toBeVisible();
  await owner.getByRole("button", { name: "Award to Quiz Wizards" }).click();
  await expect(open).toBeHidden();
  await expect(owner.getByTestId("score-0")).toHaveText("200");
  await expect(owner.getByTestId("cell-1-0")).toBeDisabled();
  await expect(team(1)).toHaveAttribute("data-turn", "true");

  // Brainstormers: double points on a 400.
  await team(1).getByRole("button", { name: "Double points" }).click();
  await expect(
    team(1).getByRole("button", { name: "Double points" }),
  ).toBeDisabled();
  await owner.getByTestId("cell-2-2").click();
  await owner.getByRole("button", { name: "Award to Brainstormers" }).click();
  await expect(owner.getByTestId("score-1")).toHaveText("800");
  await expect(team(2)).toHaveAttribute("data-turn", "true");

  // Night Owls' turn: Quiz Wizards set the pit on Night Owls, then steal.
  await team(0).getByRole("button", { name: "The pit" }).click();
  await owner.getByRole("menuitem", { name: "Take from Night Owls" }).click();
  await expect(team(0).getByRole("button", { name: "The pit" })).toBeDisabled();
  await expect(team(2).getByRole("button", { name: "Steal" })).toBeDisabled();
  await owner.getByTestId("cell-3-0").click();
  await team(0).getByRole("button", { name: "Steal" }).click();
  await expect(open).toBeHidden();
  await expect(owner.getByTestId("score-0")).toHaveText("400");
  await expect(owner.getByTestId("score-2")).toHaveText("-200");
  await expect(team(0).getByRole("button", { name: "Steal" })).toBeDisabled();
  await expect(team(0)).toHaveAttribute("data-turn", "true");

  // Score corrections.
  await owner.getByRole("button", { name: "Add 100 to Night Owls" }).click();
  await expect(owner.getByTestId("score-2")).toHaveText("-100");
  await owner
    .getByRole("button", { name: "Take 100 from Quiz Wizards" })
    .click();
  await expect(owner.getByTestId("score-0")).toHaveText("300");

  // Saved after each action: a reload shows the same game.
  await owner.reload();
  await expect(owner.getByTestId("score-0")).toHaveText("300");
  await expect(owner.getByTestId("score-1")).toHaveText("800");
  await expect(owner.getByTestId("score-2")).toHaveText("-100");
  await expect(team(0)).toHaveAttribute("data-turn", "true");
  await expect(owner.getByTestId("cell-2-2")).toBeDisabled();
  await expect(team(0).getByRole("button", { name: "Steal" })).toBeDisabled();

  // An unanswered question: nobody scores, the turn still moves on.
  await owner.getByTestId("cell-4-4").click();
  await owner.getByRole("button", { name: "No one" }).click();
  await expect(owner.getByTestId("cell-4-4")).toBeDisabled();
  await expect(owner.getByTestId("score-0")).toHaveText("300");
  await expect(team(1)).toHaveAttribute("data-turn", "true");

  // F002: the next boards prefer questions this host hasn't played.
  const spaceIds = (game) =>
    game.cells
      .filter((c) => c.category === "Space Exploration")
      .map((c) => c.questionId);
  const secondId = await createGame(owner, {
    name: "Friday Rematch",
    teams: ["Red Team", "Blue Team"],
    categories: six,
  });
  await expect(owner.getByTestId("score-0")).toHaveText("0");
  const firstFresh = (
    await json(await runtime.fetch(`/api/games/${gameId}`, { role: "owner" }))
  ).game;
  const second = (
    await json(await runtime.fetch(`/api/games/${secondId}`, { role: "owner" }))
  ).game;
  expect(second.timerSeconds).toBe(60);
  const overlap = spaceIds(second).filter((id) =>
    spaceIds(firstFresh).includes(id),
  );
  expect(overlap).toEqual([]);
  const thirdId = await createGame(owner, {
    name: "Sunday Warm-up",
    teams: ["Owls", "Foxes"],
    categories: six,
  });
  const third = (
    await json(await runtime.fetch(`/api/games/${thirdId}`, { role: "owner" }))
  ).game;
  expect(spaceIds(third).length).toBe(6);
  expect(new Set(spaceIds(third)).size).toBe(6);

  // F003: ending the game shows the winner.
  await owner.goto(`/games/${gameId}`);
  await owner.getByRole("button", { name: "End game" }).click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "End game" })
    .click();
  await expect(owner.getByTestId("result")).toContainText("Brainstormers win");
  await expect(owner.locator('[data-testid^="cell-"]:enabled')).toHaveCount(0);

  // F001: deleting a category leaves existing boards whole.
  await owner.goto("/categories");
  await owner
    .getByTestId("category-row")
    .filter({ hasText: "World Capitals" })
    .getByRole("link")
    .first()
    .click();
  await expect(
    owner.getByRole("heading", { level: 1, name: "World Capitals" }),
  ).toBeVisible();
  await owner.getByRole("button", { name: "Delete category" }).click();
  await Promise.all([
    owner.waitForURL(/\/categories$/),
    owner.getByRole("dialog").getByRole("button", { name: "Delete" }).click(),
  ]);
  const afterDelete = (
    await json(await runtime.fetch(`/api/games/${gameId}`, { role: "owner" }))
  ).game;
  expect(
    afterDelete.cells.filter((c) => c.category === "World Capitals"),
  ).toHaveLength(6);

  // F004: the games list, resume, delete.
  await owner.goto("/");
  await expect(
    owner.getByRole("heading", { level: 1, name: "Games" }),
  ).toBeVisible();
  const games = owner.getByTestId("game-row");
  await expect(games).toHaveCount(3);
  await expect(games.nth(0)).toContainText("Sunday Warm-up");
  await expect(games.nth(1)).toContainText("Friday Rematch");
  await expect(games.nth(2)).toContainText("Family Quiz Night");
  await expect(games.nth(2)).toContainText("Finished");
  await expect(games.nth(2)).toContainText("Brainstormers");
  await expect(games.nth(2)).toContainText("800");
  await expect(games.nth(1)).toContainText("In progress");
  await games
    .nth(0)
    .getByRole("button", { name: "Delete Sunday Warm-up" })
    .click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(games).toHaveCount(2);
  await Promise.all([
    owner.waitForURL(new RegExp(`/games/${secondId}$`)),
    games.nth(0).getByRole("link", { name: "Resume" }).click(),
  ]);
  await owner.getByTestId("cell-0-0").click();
  await owner.getByRole("button", { name: "Award to Red Team" }).click();
  await expect(owner.getByTestId("score-0")).toHaveText("200");
  await owner.goto("/");
  await expect(games.nth(0)).toContainText("Red Team");
  await expect(games.nth(0)).toContainText("200");
  await Promise.all([
    owner.waitForURL(new RegExp(`/games/${gameId}$`)),
    games.nth(1).getByRole("link", { name: "View" }).click(),
  ]);
  await expect(owner.getByTestId("result")).toContainText("Brainstormers win");
  const listedGames = await json(
    await runtime.fetch("/api/games", { role: "owner" }),
  );
  expect(listedGames.games.map((g) => g.name)).toEqual([
    "Friday Rematch",
    "Family Quiz Night",
  ]);

  // Phone-sized smoke.
  const phone = await (
    await runtime.context("owner", {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    })
  ).newPage();
  await phone.goto("/");
  await expect(
    phone.getByRole("heading", { level: 1, name: "Games" }),
  ).toBeVisible();
  await expect(phone.getByTestId("game-row").first()).toBeVisible();
  await phone.goto(`/games/${secondId}`);
  await expect(phone.getByTestId("cell-5-5")).toBeVisible();
  await expect(phone.getByTestId("team-1")).toBeVisible();

  // The finished game, with its result, is the app's picture.
  await owner.goto(`/games/${gameId}`);
  await expect(owner.getByTestId("result")).toBeVisible();
  await runtime.screenshot(owner);
} finally {
  await runtime.close();
}
