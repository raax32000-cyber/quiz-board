import { getEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { actorFor, type Actor } from "@/server/users";

/** The member calling a JSON route (a page or a personal access token), or a 401. */
export async function apiActor(request: Request): Promise<Actor | Response> {
  const user = await getEveryAppUser(request, env);
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  return actorFor(user);
}

export const notFound = () =>
  Response.json({ error: "Not found" }, { status: 404 });
export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
