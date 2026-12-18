// Authorization: private paths, per-member ownership, admin-only sharing, no sign-in of our own.
import {
  startRuntime,
  expect,
} from "/home/user/oss-new/control/runtime/index.mjs";
import {
  captureServerCall,
  createCategory,
  createGame,
  json,
  ownerOf,
  replayServerCall,
  seedCategory,
} from "./helpers.mjs";

const runtime = await startRuntime();
try {
  const db = await runtime.database();
  const owner = await (await runtime.context("owner")).newPage();
  const ownerCategory = await createCategory(owner, { name: "Owner Notes" });
  const ownerId = await ownerOf(db, "Owner Notes");
  const privateId = await seedCategory(db, { ownerId, name: "Private Trivia" });
  const sharedId = await seedCategory(db, {
    ownerId,
    name: "Team Shared",
    shared: true,
  });
  for (const name of ["History", "Music", "Animals", "Sports"]) {
    await seedCategory(db, { ownerId, name });
  }
  const gameId = await createGame(owner, {
    name: "Office Party",
    teams: ["Finance", "Design"],
    categories: [
      "Private Trivia",
      "Team Shared",
      "History",
      "Music",
      "Animals",
      "Sports",
    ],
  });

  const member = await (await runtime.context("member")).newPage();
  const memberCategory = await createCategory(member, { name: "Member Picks" });

  await runtime.assertPrivateAccess([
    "/",
    "/categories",
    "/games/new",
    `/games/${gameId}`,
    "/api/games",
    "/api/categories",
  ]);
  for (const path of [`/api/games/${gameId}`, `/api/categories/${privateId}`]) {
    for (const role of [undefined, "outsider"]) {
      const response = await runtime.fetch(path, { role });
      expect([401, 403]).toContain(response.status);
    }
  }

  // Games are their owner's alone.
  const memberGames = await json(
    await runtime.fetch("/api/games", { role: "member" }),
  );
  expect(memberGames.games).toEqual([]);
  expect(
    (await runtime.fetch(`/api/games/${gameId}`, { role: "member" })).status,
  ).toBe(404);
  expect(
    (
      await runtime.fetch(`/api/games/${gameId}`, {
        role: "member",
        method: "DELETE",
      })
    ).status,
  ).toBe(404);
  expect(
    (await runtime.fetch(`/api/games/${gameId}`, { role: "owner" })).status,
  ).toBe(200);
  await member.goto(`/games/${gameId}`);
  await expect(member.getByText("Game not found")).toBeVisible();
  await expect(member.getByTestId("board")).toHaveCount(0);

  // A member can't drive another member's game, even with a recorded request.
  await owner.goto(`/games/${gameId}`);
  const openCall = await captureServerCall(owner, () =>
    owner.getByTestId("cell-0-0").click(),
  );
  await expect(owner.getByTestId("open-question")).toBeVisible();
  await owner.getByRole("button", { name: "Award to Design" }).click();
  await expect(owner.getByTestId("score-1")).toHaveText("200");
  const stateBefore = await db
    .prepare("select state, version from games where id = ?")
    .bind(gameId)
    .first();
  const replayedOpen = await replayServerCall(member, openCall);
  expect(replayedOpen.text).toContain("Game not found");
  const stateAfter = await db
    .prepare("select state, version from games where id = ?")
    .bind(gameId)
    .first();
  expect(stateAfter).toEqual(stateBefore);

  // Categories: private ones are invisible to others, shared ones are pickable but not editable.
  const memberCategories = await json(
    await runtime.fetch("/api/categories", { role: "member" }),
  );
  const names = memberCategories.categories.map((c) => c.name);
  expect(names).toContain("Member Picks");
  expect(names).toContain("Team Shared");
  expect(names).not.toContain("Private Trivia");
  expect(names).not.toContain("Owner Notes");
  for (const id of [privateId, sharedId]) {
    expect(
      (await runtime.fetch(`/api/categories/${id}`, { role: "member" })).status,
    ).toBe(404);
    expect(
      (
        await runtime.fetch(`/api/categories/${id}`, {
          role: "member",
          method: "DELETE",
        })
      ).status,
    ).toBe(404);
  }
  expect(
    (await runtime.fetch(`/api/categories/${privateId}`, { role: "owner" }))
      .status,
  ).toBe(200);
  for (const id of [privateId, sharedId]) {
    await member.goto(`/categories/${id}`);
    await expect(member.getByText("Category not found")).toBeVisible();
  }
  await member.goto("/games/new");
  await expect(
    member.getByRole("checkbox", { name: "Team Shared", exact: true }),
  ).toBeVisible();
  await expect(
    member.getByRole("checkbox", { name: "Private Trivia", exact: true }),
  ).toHaveCount(0);

  // A recorded rename of the shared category, replayed by a member, changes nothing.
  await owner.goto(`/categories/${sharedId}`);
  await owner.getByLabel("Name").fill("Team Shared Quiz");
  const renameCall = await captureServerCall(owner, () =>
    owner.getByRole("button", { name: "Save" }).click(),
  );
  await expect(
    owner.getByRole("heading", { level: 1, name: "Team Shared Quiz" }),
  ).toBeVisible();
  await owner.getByLabel("Name").fill("Team Shared");
  await owner.getByRole("button", { name: "Save" }).click();
  await expect(
    owner.getByRole("heading", { level: 1, name: "Team Shared" }),
  ).toBeVisible();
  const replayedRename = await replayServerCall(member, renameCall);
  expect(replayedRename.text).toContain("Category not found");
  const sharedRow = await db
    .prepare("select name from categories where id = ?")
    .bind(sharedId)
    .first();
  expect(sharedRow.name).toBe("Team Shared");

  // Sharing is for admins: no switch for a member, and a recorded share call is refused.
  await member.goto(`/categories/${memberCategory}`);
  await expect(
    member.getByRole("heading", { level: 1, name: "Member Picks" }),
  ).toBeVisible();
  await expect(
    member.getByRole("switch", { name: "Shared with all members" }),
  ).toHaveCount(0);
  await owner.goto(`/categories/${ownerCategory}`);
  const shareSwitch = owner.getByRole("switch", {
    name: "Shared with all members",
  });
  const shareCall = await captureServerCall(owner, () => shareSwitch.click());
  await expect(shareSwitch).toBeChecked();
  expect(shareCall.body).toContain(ownerCategory);
  const forged = await replayServerCall(
    member,
    shareCall,
    shareCall.body.replaceAll(ownerCategory, memberCategory),
  );
  expect(forged.text).toContain("Only an admin can share categories");
  const memberRow = await db
    .prepare("select shared from categories where id = ?")
    .bind(memberCategory)
    .first();
  expect(memberRow.shared).toBe(0);

  // Deleting through the API is the owner's alone; the member's own works.
  expect(
    (
      await runtime.fetch(`/api/categories/${memberCategory}`, {
        role: "owner",
        method: "DELETE",
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await runtime.fetch(`/api/categories/${memberCategory}`, {
        role: "member",
        method: "DELETE",
      })
    ).status,
  ).toBe(204);

  // No sign-in of its own.
  for (const path of [
    "/login",
    "/signin",
    "/sign-in",
    "/signup",
    "/register",
    "/logout",
    "/auth/login",
    "/password",
  ]) {
    const response = await runtime.fetch(path, { role: "member" });
    expect(response.status, path).toBe(404);
  }
  await member.goto("/");
  await expect(
    member.getByRole("heading", { level: 1, name: "Games" }),
  ).toBeVisible();
  await expect(member.locator('input[type="password"]')).toHaveCount(0);
} finally {
  await runtime.close();
}
