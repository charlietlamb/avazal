import type { ReplyCase } from "./types";

const chat = (id: string, question: string): ReplyCase => ({
  id,
  question,
  requiredLinks: [],
  calls: [],
});

export const REPLY_CASES_CHAT: readonly ReplyCase[] = [
  chat("greeting-hi", "hi"),
  chat("greeting-morning", "Good morning Avazal"),
  chat("what-can-you-do", "what can you do?"),
  chat("who-are-you", "who are you"),
  chat("thanks", "thanks, that's exactly what I needed"),
];
