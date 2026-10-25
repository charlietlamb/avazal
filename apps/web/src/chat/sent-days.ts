import type { ChatMessage } from "@avazal/schema/chat-message";

export interface SentDay {
  readonly key: string;
  readonly label: string;
  readonly messages: readonly ChatMessage[];
}

export const sentDays = (
  messages: readonly ChatMessage[],
  keyOf: (at: Date) => string,
  labelOf: (at: Date) => string
): readonly SentDay[] => {
  const days = new Map<string, { label: string; messages: ChatMessage[] }>();
  const newest = messages.toSorted(
    (left, right) => right.sentAt.getTime() - left.sentAt.getTime()
  );
  for (const message of newest) {
    const key = keyOf(message.sentAt);
    const day = days.get(key) ?? {
      label: labelOf(message.sentAt),
      messages: [],
    };
    day.messages.push(message);
    days.set(key, day);
  }
  return [...days].map(([key, day]) => ({ key, ...day }));
};
