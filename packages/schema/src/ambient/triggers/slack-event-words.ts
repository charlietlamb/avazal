import type { EventWords } from "@avazal/triggers/schema/event-words";
import type { SlackEvent } from "./trigger";

export const SLACK_EVENT_WORDS: Readonly<Record<SlackEvent, EventWords>> = {
  message: { label: "New message", phrase: "a new message", short: "new" },
  reply: { label: "Thread reply", phrase: "a thread reply", short: "replies" },
  mention: {
    label: "Mentions me",
    phrase: "a message that mentions you",
    short: "mentions",
  },
  direct: {
    label: "Direct message to me",
    phrase: "a direct message",
    short: "DMs",
  },
  reaction: {
    label: "Reaction added",
    phrase: "a reaction",
    short: "reactions",
  },
  file: { label: "File shared", phrase: "a shared file", short: "files" },
};
