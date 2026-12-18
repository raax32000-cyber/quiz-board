import { createFileRoute } from "@tanstack/react-router";
import { apiActor, isUuid, notFound } from "@/server/api";
import { apiGame, deleteGame, getGame } from "@/server/games";

// One of the caller's games; anyone else's is a 404.
export const Route = createFileRoute("/api/games/$id")({
  server: {
    handlers: {
      GET: async ({
        request,
        params,
      }: {
        request: Request;
        params: { id: string };
      }) => {
        const actor = await apiActor(request);
        if (actor instanceof Response) return actor;
        if (!isUuid(params.id)) return notFound();
        const game = await getGame(actor, params.id);
        return game ? Response.json({ game: apiGame(game) }) : notFound();
      },
      DELETE: async ({
        request,
        params,
      }: {
        request: Request;
        params: { id: string };
      }) => {
        const actor = await apiActor(request);
        if (actor instanceof Response) return actor;
        if (!isUuid(params.id)) return notFound();
        return (await deleteGame(actor, params.id))
          ? new Response(null, { status: 204 })
          : notFound();
      },
    },
  },
});
