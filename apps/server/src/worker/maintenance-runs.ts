import { refreshFreeMailContacts } from "@avazal/contacts/services/free-mail-refresh";
import { Database } from "@avazal/db/client";
import { maintenanceRun } from "@avazal/db/schema";
import { and, eq, isNull, lt } from "drizzle-orm";
import { DateTime, Duration, Effect, Layer } from "effect";
import { keepRunning } from "./keep-running";

const STALE_CLAIM = Duration.hours(1);

interface MaintenanceRun<R> {
  readonly name: string;
  readonly run: Effect.Effect<unknown, never, R>;
}

const claimRun = (name: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const now = yield* DateTime.nowAsDate;
    const stale = new Date(now.getTime() - Duration.toMillis(STALE_CLAIM));
    const claimed = yield* Effect.promise(() =>
      db
        .insert(maintenanceRun)
        .values({ name, startedAt: now })
        .onConflictDoUpdate({
          target: maintenanceRun.name,
          set: { startedAt: now },
          setWhere: and(
            isNull(maintenanceRun.completedAt),
            lt(maintenanceRun.startedAt, stale)
          ),
        })
        .returning({ name: maintenanceRun.name })
    );
    return claimed.length > 0;
  });

const complete = (name: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const now = yield* DateTime.nowAsDate;
    yield* Effect.promise(() =>
      db
        .update(maintenanceRun)
        .set({ completedAt: now })
        .where(eq(maintenanceRun.name, name))
    );
  });

export const runOnce = <R>({ name, run }: MaintenanceRun<R>) =>
  Effect.gen(function* () {
    if (!(yield* claimRun(name))) {
      return false;
    }
    yield* run;
    yield* complete(name);
    yield* Effect.logInfo("maintenance run finished");
    return true;
  }).pipe(
    keepRunning("maintenance run failed"),
    Effect.annotateLogs({ maintenanceRun: name }),
    Effect.withSpan("MaintenanceRuns.runOnce", { attributes: { name } })
  );

const RUNS = [
  { name: "contacts-free-mail-domains", run: refreshFreeMailContacts },
] as const;

export const MaintenanceRunsLive = Layer.scopedDiscard(
  Effect.forkScoped(Effect.forEach(RUNS, runOnce, { discard: true }))
);
