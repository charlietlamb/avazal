import { CalendarEvents, CalendarEventsLive } from "@avazal/calendar/repositories/events";
import { CryptoLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { mailAccount } from "@avazal/db/schema";
import { SANDBOX_PROVIDER_ID } from "@avazal/mail/services/providers/sandbox-provider";
import { BunRuntime } from "@effect/platform-bun";
import { and, eq } from "drizzle-orm";
import { Console, Effect, Layer } from "effect";
import { CalendarSeedLive, seedCalendar } from "../src/dev/seed/demo/calendar";
import { seedContacts, ContactsSeedLive } from "../src/dev/seed/demo/contacts";
import { upsertIdentity } from "../src/dev/seed/test-org";

const Live = Layer.mergeAll(CalendarSeedLive, ContactsSeedLive).pipe(
  Layer.provideMerge(CryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

const program = Effect.gen(function* () {
  const db = yield* Database;
  const now = new Date();
  const owner = yield* upsertIdentity(now);
  const [account] = yield* Effect.promise(() =>
    db.select().from(mailAccount).where(and(eq(mailAccount.organizationId, owner.organizationId), eq(mailAccount.provider, SANDBOX_PROVIDER_ID)))
  );
  const context: any = { owner, now, mailAccountId: account?.id, chatWorkspaceId: "x" };
  yield* seedCalendar(context);
  yield* seedContacts(context);
  const events = yield* CalendarEvents;
  const day = 86_400_000;
  const view = yield* events.between(owner, { from: new Date(now.getTime() - 7 * day), to: new Date(now.getTime() + 15 * day), firstDate: "2000-01-01", endDate: "2100-01-01" });
  yield* Console.log("events", view.length);
}).pipe(Effect.provide(Layer.mergeAll(Live, CalendarEventsLive.pipe(Layer.provide(Live)))));

BunRuntime.runMain(program);
