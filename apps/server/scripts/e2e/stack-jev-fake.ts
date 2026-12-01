import {
  type JevAnswers,
  type JevRequest,
  jevReply,
} from "@avazal/ai/services/jev/jev-memory";
import { Record } from "effect";

const ASKS = /\?/;

const STOP = new Set([
  "a",
  "an",
  "the",
  "to",
  "of",
  "in",
  "on",
  "for",
  "and",
  "or",
  "is",
  "are",
  "about",
  "with",
  "our",
  "my",
  "any",
  "anything",
]);

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "" && !STOP.has(word));

const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  billing: [
    "invoice",
    "invoiced",
    "charged",
    "refund",
    "payment",
    "card",
    "stripe",
    "factura",
    "facturation",
  ],
  pricing: ["price", "prices", "plan", "plans", "cost", "discount"],
  security: ["breach", "leaked", "password", "credential", "phishing", "2fa"],
  outage: ["down", "unreachable", "502", "500s"],
  hiring: ["candidate", "interview", "offer", "recruit"],
  onboarding: ["signup", "sign-up", "new users", "activation"],
  churn: ["cancel", "cancelling", "canceled", "leaving", "downgrade"],
};

const aboutScore = (topic: string, text: string) => {
  const wanted = words(topic);
  const have = new Set(words(text));
  const lower = text.toLowerCase();
  if (wanted.length === 0) {
    return 0.04;
  }
  const direct = wanted.filter((word) =>
    [...have].some((token) => token.startsWith(word.slice(0, 5)))
  ).length;
  if (direct === wanted.length) {
    return 0.93;
  }
  const related = wanted.some((word) =>
    (SYNONYMS[word] ?? []).some((synonym) => lower.includes(synonym))
  );
  if (related) {
    return 0.78;
  }
  return direct > 0 ? 0.55 : 0.04;
};

const TYPES = [
  [
    "bug",
    /\b(broken|bug|error|errors|crash|crashes|crashing|fails|failing|failed|500|not working|doesn'?t work|can'?t log ?in|is down|went down)\b/i,
  ],
  [
    "feature_request",
    /(would be (great|nice)|feature request|could we add|it'?d be nice|wish (it|we|you)|please add|can you add|support for)/i,
  ],
  ["request", /\b(can you|could you|please|pls|need you to|review|approve)\b/i],
  ["question", /\?/],
] as const;

const messageType = (text: string) => {
  const hit = TYPES.find(([, pattern]) => pattern.test(text));
  const choice = hit?.[0] ?? "other";
  const options = ["bug", "question", "request", "feature_request", "other"];
  return Object.fromEntries(
    options.map((option) => [option, option === choice ? 0.86 : 0.035])
  );
};

const textOf = (state: unknown) => {
  const message = (state as { message?: { text?: unknown } } | null)?.message;
  return typeof message?.text === "string"
    ? message.text
    : JSON.stringify(state);
};

const topicOf = (wire: unknown) =>
  /topic: "(.+?)"\?/.exec(JSON.stringify(wire).replaceAll('\\"', '"'))?.[1];

const probability = (
  key: string,
  asks: boolean,
  wire: unknown,
  text: string
) => {
  if (key === "needs_reply") {
    return asks ? 0.92 : 0.08;
  }
  if (key === "from_person") {
    return 0.95;
  }
  if (key === "message_type") {
    return messageType(text);
  }
  if (key === "is_incident") {
    return /\b(down|outage|all (our )?users|data loss|breach)\b/i.test(text)
      ? 0.9
      : 0.04;
  }
  if (key === "asks_action") {
    return /\?|\b(please|can you|could you)\b/i.test(text) ? 0.85 : 0.06;
  }
  if (key.startsWith("about_")) {
    const topic = topicOf(wire);
    return topic === undefined ? 0.04 : aboutScore(topic, text);
  }
  return 0.04;
};

const stackAnswers: JevAnswers = ({ questions, state }) => {
  const asks = ASKS.test(JSON.stringify(state));
  const text = textOf(state);
  return Record.map(questions, (wire, key) =>
    probability(key, asks, wire, text)
  );
};

export const stackJevReply = (request: JevRequest) =>
  jevReply(stackAnswers, request);
