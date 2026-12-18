import { createFileRoute } from "@tanstack/react-router";
import { apiActor, isUuid, notFound } from "@/server/api";
import {
  deleteCategory,
  getCategory,
  NotFoundError,
} from "@/server/categories";

// A category with its questions, for whoever may edit it; anyone else gets a 404.
export const Route = createFileRoute("/api/categories/$id")({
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
        const category = await getCategory(actor, params.id);
        return category ? Response.json({ category }) : notFound();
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
        try {
          await deleteCategory(actor, params.id);
        } catch (error) {
          if (error instanceof NotFoundError) return notFound();
          throw error;
        }
        return new Response(null, { status: 204 });
      },
    },
  },
});
