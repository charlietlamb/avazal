import type { ChatArrival } from "../../repositories/ambient/chat-arrivals";
import { truncate } from "../facts/excerpt";
import { neutralizeChat } from "../prompts/neutralize";
import { asksModel } from "./label";

const TEXT_CHARS = 4000;

const inThread = (arrival: ChatArrival, messageId: string) =>
  arrival.threadId !== messageId;

export const jevState = (arrival: ChatArrival, messageId: string) => ({
  message: {
    text: truncate(neutralizeChat(arrival.text), TEXT_CHARS),
    author: arrival.authorKind,
    place: arrival.place.kind,
    shared_channel: arrival.place.shared,
    in_thread: inThread(arrival, messageId),
  },
});

export const reachesJev = (arrival: ChatArrival, messageId: string) =>
  arrival.authorKind !== "app" &&
  asksModel(arrival.text, arrival.place.direct || inThread(arrival, messageId));
