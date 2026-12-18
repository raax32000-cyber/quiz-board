import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import { actionSchema } from "@/server/board";
import { pickableCategories } from "@/server/categories";
import * as games from "@/server/games";
import { actorFor } from "@/server/users";

export const getGames = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) =>
    games.listGames(await actorFor(context.user)),
  );

export const getGame = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) =>
    z
      .object({ id: z.string().max(100) })
      .strict()
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const actor = await actorFor(context.user);
    if (!games.gameIdInput.safeParse(data).success) return null;
    return games.getGame(actor, data.id);
  });

export const getSetupChoices = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    const choices = await pickableCategories(await actorFor(context.user));
    return choices.map((c) => ({
      id: c.id,
      name: c.name,
      groupLabel: c.groupLabel,
      own: c.own,
    }));
  });

export const createGame = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => games.createGameInput.parse(data))
  .handler(async ({ data, context }) =>
    games.createGame(await actorFor(context.user), data),
  );

const actInput = z
  .object({ id: z.string().uuid(), action: actionSchema })
  .strict();

export const playMove = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => actInput.parse(data))
  .handler(async ({ data, context }) =>
    games.act(await actorFor(context.user), data.id, data.action),
  );

export const deleteGame = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => games.gameIdInput.parse(data))
  .handler(async ({ data, context }) => {
    const deleted = await games.deleteGame(
      await actorFor(context.user),
      data.id,
    );
    if (!deleted) throw new Error("Game not found");
    return { id: data.id };
  });
