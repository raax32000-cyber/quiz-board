import { createFileRoute } from "@tanstack/react-router";
import { apiActor } from "@/server/api";
import { apiGame, listGames } from "@/server/games";

// The caller's own games, newest first.
export const Route = createFileRoute("/api/games")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const actor = await apiActor(request);
        if (actor instanceof Response) return actor;
        const games = await listGames(actor);
        return Response.json({
          games: games.map((g) => {
            const { cells: _cells, columns: _columns, ...rest } = apiGame(g);
            return rest;
          }),
        });
      },
    },
  },
});
