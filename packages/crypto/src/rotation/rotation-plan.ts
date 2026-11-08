import { Data, Duration } from "effect";
import { KEY_TTL } from "../keys/keyring";

const CACHE_DRAIN = Duration.times(KEY_TTL, 2);
const RECHECK_LOCKED = Duration.seconds(30);

export type RotationStep = Data.TaggedEnum<{
  Resealed: { readonly rows: number };
  Waiting: { readonly after: Duration.Duration };
  Finished: { readonly outcome: "destroyed" | "kept" | "not retired" };
}>;

export const RotationStep = Data.taggedEnum<RotationStep>();

export type OldKey =
  | { readonly _tag: "Current" }
  | { readonly _tag: "Gone" }
  | { readonly _tag: "Retired"; readonly retiredAt: Date };

export interface RotationState {
  readonly key: OldKey;
  readonly now: Date;
  readonly referenced: boolean;
  readonly resealed: number;
  readonly retained: boolean;
}

export type RotationPlan =
  | { readonly _tag: "Report"; readonly step: RotationStep }
  | { readonly _tag: "DestroyOldKey" };

const report = (step: RotationStep): RotationPlan => ({ _tag: "Report", step });

export const planRotation = (state: RotationState): RotationPlan => {
  if (state.key._tag === "Current") {
    return report(RotationStep.Finished({ outcome: "not retired" }));
  }
  if (state.key._tag === "Gone") {
    return report(RotationStep.Finished({ outcome: "destroyed" }));
  }
  if (state.resealed > 0) {
    return report(RotationStep.Resealed({ rows: state.resealed }));
  }
  if (state.referenced) {
    return report(RotationStep.Waiting({ after: RECHECK_LOCKED }));
  }
  if (state.retained) {
    return report(RotationStep.Finished({ outcome: "kept" }));
  }
  const drained =
    state.key.retiredAt.getTime() + Duration.toMillis(CACHE_DRAIN);
  const left = drained - state.now.getTime();
  return left > 0
    ? report(RotationStep.Waiting({ after: Duration.millis(left) }))
    : { _tag: "DestroyOldKey" };
};
