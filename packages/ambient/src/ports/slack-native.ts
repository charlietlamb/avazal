import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  NativeDelivery,
  SlackDestination,
  SlackEvidence,
  SlackNativeInput,
} from "@avazal/schema/ambient/triggers/native-slack";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

type Receipt = Extract<
  NativeDelivery,
  { readonly _tag: "Delivered" }
>["receipt"];

export class SlackNative extends Context.Tag("@avazal/ambient/SlackNative")<
  SlackNative,
  {
    readonly modelAvailable: (organizationId: string) => boolean;
    readonly enabledFor?: (organizationId: string) => boolean;
    readonly destination: (
      member: Member,
      approved: SlackDestination
    ) => Effect.Effect<"approved" | "changed" | "dm_off">;
    readonly canRead: (
      member: Member,
      input: SlackNativeInput
    ) => Effect.Effect<boolean>;
    readonly evidence: (
      member: Member,
      input: SlackNativeInput
    ) => Effect.Effect<Option.Option<readonly SlackEvidence[]>>;
    readonly send: (
      member: Member,
      destination: SlackDestination,
      key: AgentRunId,
      text: string
    ) => Effect.Effect<
      | { readonly _tag: "Accepted"; readonly receipt: Omit<Receipt, "key"> }
      | { readonly _tag: "Throttled"; readonly retryAfterMs: number }
      | { readonly _tag: "Rejected" }
      | { readonly _tag: "Uncertain" }
    >;
    readonly decide: (
      member: Member,
      input: SlackNativeInput,
      evidence: readonly SlackEvidence[]
    ) => Effect.Effect<unknown>;
  }
>() {}
