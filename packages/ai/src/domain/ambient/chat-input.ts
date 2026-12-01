import type { Shortlisted } from "@avazal/ambient/domain/triggers/item-match";
import type { ChatArrival } from "../../repositories/ambient/chat-arrivals";
import { truncate } from "../facts/excerpt";
import { neutralizeChat } from "../prompts/neutralize";
import { asksModel } from "./label";
import { itemKey } from "./questions";

const TEXT_CHARS = 4000;
const TITLE_CHARS = 200;
const ELIDED = "\n[…]\n";

const inThread = (arrival: ChatArrival, messageId: string) =>
  arrival.threadId !== messageId;

const headAndTail = (text: string, max = TEXT_CHARS) => {
  if (text.length <= max) {
    return text;
  }
  const half = Math.floor((max - ELIDED.length) / 2);
  return `${text.slice(0, half)}${ELIDED}${text.slice(-half)}`;
};

const todosOf = (items: readonly Shortlisted[]) =>
  items.length === 0
    ? {}
    : {
        todos: items.map(({ title, done, linked }, index) => ({
          key: itemKey(index),
          title: truncate(neutralizeChat(title), TITLE_CHARS),
          status: done ? "done" : "open",
          linked_from_message: linked,
        })),
      };

export const jevState = (
  arrival: ChatArrival,
  messageId: string,
  items: readonly Shortlisted[] = []
) => ({
  message: {
    text: headAndTail(neutralizeChat(arrival.text)),
    author: arrival.author.kind,
    place: arrival.place.kind,
    shared_channel: arrival.place.shared,
    in_thread: inThread(arrival, messageId),
  },
  ...todosOf(items),
});

export const reachesJev = (
  arrival: ChatArrival,
  messageId: string,
  items: readonly Shortlisted[] = []
) =>
  !arrival.ownApp &&
  (items.length > 0 ||
    asksModel(
      arrival.text,
      arrival.place.direct || inThread(arrival, messageId)
    ));
