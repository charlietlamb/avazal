import type { DescribeReply } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

export class TriggerDescriber extends Context.Tag(
  "@avazal/ambient/TriggerDescriber"
)<
  TriggerDescriber,
  {
    readonly describe: (
      member: Member,
      text: string,
      current: Option.Option<TriggerDraft>
    ) => Effect.Effect<DescribeReply>;
  }
>() {}
