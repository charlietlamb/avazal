import type { IncomingMessage } from "../changes";

export const onBehalfOfPerson = (
  message: IncomingMessage,
  people: ReadonlySet<string>
): IncomingMessage => {
  const { author } = message;
  if (
    author._tag !== "App" ||
    author.memberId === null ||
    !people.has(author.memberId)
  ) {
    return message;
  }
  return {
    ...message,
    author: { _tag: "Member", memberId: author.memberId },
    kind: message.kind === "app" ? "message" : message.kind,
  };
};
