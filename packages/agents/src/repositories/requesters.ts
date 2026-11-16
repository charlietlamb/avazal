import type { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Array as Arr, type Context, Effect, Option } from "effect";
import type { Requester } from "../harness/harness";

export const requesterOf = (
  db: Context.Tag.Service<typeof Database>,
  session: Pick<Session, "userId">
) =>
  Effect.promise(() =>
    db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, session.userId))
      .limit(1)
  ).pipe(
    Effect.map(Arr.head),
    Effect.map(
      Option.getOrElse((): Requester => ({ name: "Someone", email: "" }))
    )
  );
