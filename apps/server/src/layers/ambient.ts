import { ChatClassifierLive } from "@avazal/ai/services/ambient/chat-classifier";
import { Layer } from "effect";
import { MessageArrivalsLive } from "../adapters/message-arrivals";

export const AmbientLive = Layer.mergeAll(
  ChatClassifierLive,
  MessageArrivalsLive
);
