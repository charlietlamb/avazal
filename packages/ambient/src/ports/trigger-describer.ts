import type {
  DescribeInput,
  DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";

export class TriggerDescriber extends Context.Tag(
  "@avazal/ambient/TriggerDescriber"
)<
  TriggerDescriber,
  {
    readonly describe: (
      member: Member,
      input: DescribeInput
    ) => Effect.Effect<DescribeReply>;
  }
>() {}
