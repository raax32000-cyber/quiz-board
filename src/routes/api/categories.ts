import { createFileRoute } from "@tanstack/react-router";
import { apiActor } from "@/server/api";
import { listCategories } from "@/server/categories";

// The caller's own categories and those shared with every member.
export const Route = createFileRoute("/api/categories")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const actor = await apiActor(request);
        if (actor instanceof Response) return actor;
        return Response.json({ categories: await listCategories(actor) });
      },
    },
  },
});
