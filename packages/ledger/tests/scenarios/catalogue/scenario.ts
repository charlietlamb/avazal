import type { Effect } from "effect";
import type { InboxItem, ShownAs } from "../../../src/schema/inbox";
import type { Org, OrgOptions } from "../harness/synthetic-org";
import type { Who } from "../org/cast";

export type Roots = Readonly<Record<string, string>>;

export interface Row {
  readonly action?: InboxItem["action"];
  readonly cause?: string;
  readonly chain?: string;
  readonly lane?: string;
  readonly reason?: InboxItem["reason"];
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

export type Step<A> = Effect.Effect<A>;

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
