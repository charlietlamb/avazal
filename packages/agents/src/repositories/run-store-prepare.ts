import type { GitHubNativeInput } from "@avazal/schema/ambient/triggers/native-github";
import { Duration, Effect } from "effect";
import type { StoreContext } from "./run-store-context";
import type { NewRun, RunQuota, StartSnapshot } from "./run-store-shape";
import { SealedRuns } from "./sealed-rows";

const START_GRACE = Duration.minutes(2);

export const makePrepareRun = ({ sealed, now, later }: StoreContext) =>
  Effect.fn("RunStore.prepare")(function* (
    {
      model = null,
      modelFallback = null,
      nativeInput = null,
      nativeProgress = null,
      captain = null,
      executor = "connected",
      ...run
    }: NewRun,
    origin:
      | (Pick<RunQuota, "triggerId"> &
          Partial<Pick<RunQuota, "cause" | "match" | "thread">>)
      | null,
    approvals: StartSnapshot | null,
    githubInput?: GitHubNativeInput
  ) {
    const at = yield* now;
    const full = {
      ...run,
      model,
      executor,
      nativeKind: githubInput === undefined ? null : ("github" as const),
      nativeInput: githubInput ?? nativeInput,
      nativeResult: null,
      nativeProgress,
      modelFallback,
      lastSeq: 0,
      watch: true,
      leaseOwner: executor === "native" ? null : "starting",
      leaseUntil: executor === "native" ? null : yield* later(START_GRACE),
      reply: null,
      triggerId: origin?.triggerId ?? null,
      triggerCause: origin?.cause ?? null,
      match: origin?.match ?? null,
      threadKey: origin?.thread ?? null,
      captain,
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
