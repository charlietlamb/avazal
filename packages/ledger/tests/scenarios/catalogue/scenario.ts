import type { Effect, Layer } from "effect";
import type { ShownAs } from "../../../src/schema/inbox";
import type { scenarioLayer } from "../harness/scenario-layer";
import type { Org, OrgOptions } from "../harness/synthetic-org";
import type { Who } from "../org/cast";

type ScenarioServices = Layer.Layer.Success<typeof scenarioLayer>;

export type Roots = Readonly<Record<string, string>>;

interface Row {
  readonly cause?: string;
  readonly chain?: string;
  readonly root: string;
  readonly shownAs?: ShownAs;
}

interface View {
  readonly done?: readonly Row[];
  readonly needsYou: readonly Row[];
  readonly waiting?: readonly Row[];
}

type MarkKind =
  | "done"
  | "not_ask"
  | "not_mine"
  | { readonly snoozeHours: number };

interface MarkStep {
  readonly mark: MarkKind;
  readonly root: string;
  readonly who: Who;
}

interface ChainWaiting {
  readonly chain: string;
  readonly rows: readonly { readonly addressee: Who; readonly root: string }[];
}

export type Step<A> = Effect.Effect<A, never, ScenarioServices>;

export interface ScenarioOf<R extends Roots> {
  readonly after?: (org: Org, roots: R) => Step<unknown>;
  readonly hoursLater?: number;
  readonly judge?: "off" | "safeguard";
  readonly marks?: (roots: R) => readonly MarkStep[];
  readonly name: string;
  readonly org?: OrgOptions;
  readonly replay?: true;
  readonly sees: (roots: R) => Partial<Record<Who, View>>;
  readonly story: (org: Org) => Step<R>;
  readonly waiting?: (roots: R) => ChainWaiting;
}

export type Scenario = ScenarioOf<Roots>;

export const doneFor = (root: string, cause?: string): View => ({
  needsYou: [],
  done: [cause === undefined ? { root } : { root, cause }],
});

export const scenario = <R extends Roots>(definition: ScenarioOf<R>) =>
  definition as unknown as Scenario;
