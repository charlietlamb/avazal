import { Data } from "effect";

const MESSAGES = {
  MissingLink: "Couldn’t get a Slack message link",
  MissingMessage: "This message is no longer available",
  InvalidLink: "Invalid Slack message link",
} as const;

type Reason = keyof typeof MESSAGES;

export class MessageReferenceFailure extends Data.TaggedError(
  "MessageReferenceFailure"
)<{
  readonly reason: Reason;
  readonly message: string;
}> {
  constructor(reason: Reason) {
    super({ reason, message: MESSAGES[reason] });
  }
}
