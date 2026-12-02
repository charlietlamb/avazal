import { Duration, Effect } from "effect";
import type { StoreContext } from "./run-store-context";
import type { NewRun, RunQuota, StartSnapshot } from "./run-store-shape";
import { SealedRuns } from "./sealed-rows";

const START_GRACE = Duration.minutes(2);

export const makePrepareRun = ({ sealed, now, later }: StoreContext) =>
  Effect.fn("RunStore.prepare")(function* (
    run: NewRun,
    origin: Pick<RunQuota, "triggerId"> &
        Partial<Pick<RunQuota, "cause" | "match" | "thread">> | null,
    approvals: StartSnapshot | null,
    nativeKind: "github" | null = null
  ) {
    const at = yield* now;
    const full = {
      ...run,
      model: run.model ?? null,
      executor: run.executor ?? "connected",
      nativeKind,
      nativeInput: run.nativeInput ?? null,
      nativeResult: null,
      nativeProgress: run.nativeProgress ?? null,
      modelFallback: run.modelFallback ?? null,
      lastSeq: 0,
      watch: true,
      leaseOwner: run.executor === "native" ? null : "starting",
      leaseUntil: run.executor === "native" ? null : yield* later(START_GRACE),
      reply: null,
      triggerId: origin?.triggerId ?? null,
      triggerCause: origin?.cause ?? null,
      match: origin?.match ?? null,
      threadKey: origin?.thread ?? null,
      captain: run.captain ?? null,
      preapproved: approvals?.preapproved ?? null,
      places: approvals?.places ?? null,
      reads: approvals?.reads ?? null,
      routes: approvals?.routes ?? null,
      outcome: null,
      deliveries: null,
      createdAt: at,
      updatedAt: at,
    };
    const [sealedRow] = yield* sealed.seal(SealedRuns, [full]);
    if (sealedRow === undefined) {
      return yield* Effect.die(new Error("sealing returned no row"));
    }
    return { full, sealedRow };
  });
