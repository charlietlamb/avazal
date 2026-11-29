import type { DescribeReply } from "@avazal/schema/ambient/triggers/describe";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { Effect, Layer, type Option } from "effect";
import { TriggerDescriber } from "../../src/ports/trigger-describer";
import { DescribeRateLimitLive } from "../../src/services/describe-rate-limit";

export interface DescribeCall {
  readonly current: Option.Option<TriggerDraft>;
  readonly member: Member;
  readonly text: string;
}

export const describeCalls: DescribeCall[] = [];

export const DESCRIBED: DescribeReply = {
  _tag: "Clarify",
  question: "Which channel should it watch?",
  choices: ["#support", "#bugs"],
};

export const RecordedDescribeLive = Layer.merge(
  Layer.succeed(TriggerDescriber, {
    describe: (member, text, current) =>
      Effect.sync(() => {
        describeCalls.push({ member, text, current });
        return DESCRIBED;
      }),
  }),
  DescribeRateLimitLive
);
