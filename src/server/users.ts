import { isAdmin } from "@every-app/sdk/server";
import { db } from "@/db";
import { users } from "@/db/schema";

/** Who is acting: the Gateway's verified user, as the queries need it. */
export interface Actor {
  id: string;
  email: string;
  admin: boolean;
}

/** Records the person on first sight (and keeps their email current). */
export async function actorFor(user: {
  id: string;
  email: string;
  orgRole: string;
}): Promise<Actor> {
  await db
    .insert(users)
    .values({ id: user.id, email: user.email })
    .onConflictDoUpdate({ target: users.id, set: { email: user.email } });
  return { id: user.id, email: user.email, admin: isAdmin(user) };
}
