import type { Effect } from "effect";
import type { Who } from "../org/cast";

interface LinkDecision {
  readonly decidedBy: string;
  readonly from: string;
  readonly op?: "retract";
  readonly rel: string;
  readonly tier: "confirmed" | "rejected";
  readonly to: string;
}

interface ThreadLink {
  readonly from: string;
  readonly rel: string;
  readonly tier: string;
  readonly to: string;
}

export interface Transport {
  readonly confirm: (members: readonly Who[]) => Effect.Effect<void>;
  readonly decide: (decision: LinkDecision) => Effect.Effect<void>;
  readonly github: (
    event: string,
    body: unknown,
    guid: string
  ) => Effect.Effect<void>;
  readonly linear: (
    body: { readonly type: string },
    delivery: string
  ) => Effect.Effect<void>;
  readonly links: (ask: string) => Effect.Effect<readonly ThreadLink[]>;
  readonly settle: Effect.Effect<void>;
  readonly slack: (event: object) => Effect.Effect<void>;
}
