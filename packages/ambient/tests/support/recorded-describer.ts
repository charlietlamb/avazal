import type {
  DescribeInput,
  DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import type { Member } from "@avazal/schema/principal";
import { Effect, Layer } from "effect";
import { TriggerDescriber } from "../../src/ports/trigger-describer";
import { DescribeRateLimitLive } from "../../src/services/describe-rate-limit";

export interface DescribeCall {
  readonly input: DescribeInput;
  readonly member: Member;
}

export const describeCalls: DescribeCall[] = [];

export const DESCRIBED: DescribeReply = {
  _tag: "Clarify",
  question: "Which channel should it watch?",
  choices: ["#support", "#bugs"],
};

export const RecordedDescribeLive = Layer.merge(
  Layer.succeed(TriggerDescriber, {
    describe: (member, input) =>
      Effect.sync(() => {
        describeCalls.push({ member, input });
        return DESCRIBED;
      }),
  }),
  DescribeRateLimitLive
);
