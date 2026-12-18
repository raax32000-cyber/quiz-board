// Shared helpers for the release checks.
import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

const SAMPLE = {
  "Space Exploration": [
    ["Which planet is known as the Red Planet?", "Mars"],
    ["What is the name of our galaxy?", "The Milky Way"],
    ["Who was the first person to walk on the Moon?", "Neil Armstrong"],
    ["Which planet has the most prominent rings?", "Saturn"],
    ["What is the largest planet in the solar system?", "Jupiter"],
    ["How many minutes does sunlight take to reach Earth, roughly?", "About 8"],
    ["Which space telescope launched in 2021?", "James Webb"],
    ["What is the hottest planet in the solar system?", "Venus"],
  ],
};

/** Questions for a seeded category: `perValue` at each of 200, 400 and 600. */
function questionsFor(name, perValue) {
  const rows = [];
  for (const points of [200, 400, 600]) {
    for (let i = 1; i <= perValue; i += 1) {
      const pool = SAMPLE[name];
      const pair = pool?.[(points / 200 - 1) * perValue + i - 1];
      rows.push({
        text: pair?.[0] ?? `${name}: question ${i} for ${points}`,
        answer: pair?.[1] ?? `${name} answer ${i} (${points})`,
        points,
      });
    }
  }
  return rows;
}

/** Inserts a category with its questions straight into D1. Returns its id. */
export async function seedCategory(
  db,
  { ownerId, name, group = "", perValue = 2, shared = false },
) {
  const id = crypto.randomUUID();
  const now = Date.now();
  const statements = [
    db
      .prepare(
        "insert into categories (id, owner_id, name, description, group_label, shared, created_at, updated_at) values (?, ?, ?, '', ?, ?, ?, ?)",
      )
      .bind(id, ownerId, name, group, shared ? 1 : 0, now, now),
  ];
  for (const q of questionsFor(name, perValue)) {
    statements.push(
      db
        .prepare(
          "insert into questions (id, category_id, text, answer, points, created_at) values (?, ?, ?, ?, ?, ?)",
        )
        .bind(crypto.randomUUID(), id, q.text, q.answer, q.points, now),
    );
  }
  await db.batch(statements);
  return id;
}

/** The Gateway user id that owns the named category. */
export async function ownerOf(db, categoryName) {
  const row = await db
    .prepare("select owner_id from categories where name = ?")
    .bind(categoryName)
    .first();
  expect(row?.owner_id).toBeTruthy();
  return row.owner_id;
}

/** Creates a category through the categories page and opens it. Returns its id. */
export async function createCategory(
  page,
  { name, description = "", group = "" },
) {
  await page.goto("/categories");
  await page.getByRole("button", { name: "New category" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Description").fill(description);
  await dialog.getByLabel("Group").fill(group);
  await Promise.all([
    page.waitForURL(/\/categories\/[0-9a-f-]{36}$/),
    dialog.getByRole("button", { name: "Create" }).click(),
  ]);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url().split("/").pop();
}

/** Adds a question on the open category page. */
export async function addQuestion(page, { text, answer, points }) {
  const form = page.getByTestId("add-question");
  await form.getByLabel("Question").fill(text);
  await form.getByLabel("Answer").fill(answer);
  await form.getByTestId(`points-${points}`).click();
  await form.getByRole("button", { name: "Add question" }).click();
  await expect(
    page.getByTestId("question-row").filter({ hasText: text }),
  ).toBeVisible();
}

/** Sets up a game through the setup page and waits for its board. Returns its id. */
export async function createGame(
  page,
  { name, teams, categories, lifelines, seconds },
) {
  await page.goto("/games/new");
  await page.getByLabel("Game name").fill(name);
  for (let i = 2; i < teams.length; i += 1) {
    await page.getByRole("button", { name: "Add team" }).click();
  }
  for (let i = 0; i < teams.length; i += 1) {
    await page.getByLabel(`Team ${i + 1} name`).fill(teams[i]);
  }
  if (seconds !== undefined) {
    await page.getByLabel("Seconds per question").fill(String(seconds));
  }
  for (const category of categories) {
    await page.getByRole("checkbox", { name: category, exact: true }).click();
  }
  if (lifelines) {
    for (const lifeline of [
      "Double points",
      "Switch question",
      "Extend time",
      "Steal",
      "The pit",
    ]) {
      const box = page.getByRole("checkbox", { name: lifeline, exact: true });
      const on = (await box.getAttribute("aria-checked")) === "true";
      if (on !== lifelines.includes(lifeline)) await box.click();
    }
  }
  await Promise.all([
    page.waitForURL(/\/games\/[0-9a-f-]{36}$/),
    page.getByRole("button", { name: "Start game" }).click(),
  ]);
  await expect(page.getByTestId("board")).toBeVisible();
  return page.url().split("/").pop();
}

/** Records the next server-function POST the action sends. */
export async function captureServerCall(page, action) {
  const [request] = await Promise.all([
    page.waitForRequest(
      (r) => r.method() === "POST" && r.url().includes("/_serverFn/"),
    ),
    action(),
  ]);
  const headers = {};
  for (const [key, value] of Object.entries(request.headers())) {
    if (key === "content-type" || key === "accept" || key.startsWith("x-tsr"))
      headers[key] = value;
  }
  return { url: request.url(), body: request.postData(), headers };
}

/** Sends a recorded server-function call from another person's page. */
export async function replayServerCall(page, call, body = call.body) {
  return page.evaluate(
    async ({ url, headers, body }) => {
      const response = await fetch(url, { method: "POST", headers, body });
      return { status: response.status, text: await response.text() };
    },
    { url: call.url, headers: call.headers, body },
  );
}

export async function json(response) {
  expect(response.status).toBe(200);
  return response.json();
}
