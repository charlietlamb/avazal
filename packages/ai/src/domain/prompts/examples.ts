import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import { stripQuotedAndSignature } from "@avazal/schema/mail/content/quoted";
import { truncate } from "../facts/excerpt";

const EXAMPLE_LIMIT = 5;
const SAME_SENDER_LIMIT = 4;
const EXAMPLE_CHARS = 600;

export interface ExampleCandidate {
  readonly at: Date;
  readonly text: string;
  readonly threadId: string;
  readonly to: string;
}

export interface Example {
  readonly text: string;
  readonly toSender: boolean;
}

interface Cleaned extends Example {
  readonly threadId: string;
}

const withoutSignature = (text: string, signature: string | null) => {
  if (signature === null || signature.trim() === "") {
    return text;
  }
  const at = text.indexOf(signature.trim());
  return at === -1 ? text : text.slice(0, at);
};

const clean = (
  candidate: ExampleCandidate,
  senderEmail: string,
  signature: string | null
): Cleaned => ({
  threadId: candidate.threadId,
  toSender: parseAddressList(candidate.to).some(
    ({ email }) => email === senderEmail
  ),
  text: truncate(
    stripQuotedAndSignature(withoutSignature(candidate.text, signature)),
    EXAMPLE_CHARS
  ),
});

const onePerThread = (
  pool: readonly Cleaned[],
  taken: ReadonlySet<string>,
  limit: number
) => {
  const chosen: Cleaned[] = [];
  const threads = new Set(taken);
  for (const example of pool) {
    if (chosen.length === limit) {
      break;
    }
    if (!threads.has(example.threadId)) {
      threads.add(example.threadId);
      chosen.push(example);
    }
  }
  return chosen;
};

export const pickExamples = (
  candidates: readonly ExampleCandidate[],
  senderEmail: string,
  signature: string | null
): readonly Example[] => {
  const cleaned = [...candidates]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map((candidate) => clean(candidate, senderEmail.toLowerCase(), signature))
    .filter((example) => example.text !== "");
  const toSender = onePerThread(
    cleaned.filter((example) => example.toSender),
    new Set(),
    SAME_SENDER_LIMIT
  );
  const fill = onePerThread(
    cleaned,
    new Set(toSender.map((example) => example.threadId)),
    EXAMPLE_LIMIT - toSender.length
  );
  return [...toSender, ...fill].map(({ text, toSender: sender }) => ({
    text,
    toSender: sender,
  }));
};
