import type { Shortlisted } from "@avazal/ambient/domain/triggers/item-match";
import type { ChatArrival } from "../../repositories/ambient/chat-arrivals";
import { truncate } from "../facts/excerpt";
import { neutralizeChat } from "../prompts/neutralize";
import { asksModel } from "./label";
import { itemKey } from "./questions";

const TEXT_CHARS = 4000;
const TITLE_CHARS = 200;

const inThread = (arrival: ChatArrival, messageId: string) =>
  arrival.threadId !== messageId;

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
    text: truncate(neutralizeChat(arrival.text), TEXT_CHARS),
    author: arrival.authorKind,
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
  arrival.authorKind !== "app" &&
  (items.length > 0 ||
    asksModel(
      arrival.text,
      arrival.place.direct || inThread(arrival, messageId)
    ));
