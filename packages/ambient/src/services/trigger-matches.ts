import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Context, type Effect } from "effect";

export type Matched = Extract<Fired, { readonly _tag: "Matched" }>;

export type TriggerMatch = Omit<Matched, "_tag"> & {
  readonly trigger: Trigger;
};

export interface TriggerMatchesShape {
  readonly onMatch: (input: TriggerMatch) => Effect.Effect<void>;
}

export class TriggerMatches extends Context.Tag(
  "@avazal/ambient/TriggerMatches"
)<TriggerMatches, TriggerMatchesShape>() {}
