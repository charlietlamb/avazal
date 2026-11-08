import {
  type DraftRequest,
  draftRequest,
} from "../src/domain/drafts/draft-request";
import type { Address } from "../src/domain/facts/facts";
import { pickExamples } from "../src/domain/prompts/examples";
import { toPromptMessage } from "../src/domain/prompts/prompt-thread";
import type { DraftCase } from "./draft-case";

const EXAMPLE_SPACING_MS = 60_000;

const formatAddress = (address: Address) =>
  address.name === undefined
    ? address.email
    : `${address.name} <${address.email}>`;

const ownerName = (owner: Address) => owner.name ?? owner.email;

const exampleCandidates = (testCase: DraftCase) =>
  testCase.examples.map((example, index) => ({
    at: new Date(testCase.today.getTime() - index * EXAMPLE_SPACING_MS),
    text: example.body,
    threadId: `${testCase.id}-example-${index}`,
    to: formatAddress(example.to),
  }));

export const draftInput = (testCase: DraftCase): DraftRequest => {
  const ownerEmail = testCase.owner.email.toLowerCase();
  const thread = testCase.thread.map((message) =>
    toPromptMessage({
      at: message.sentAt,
      fromAddress: formatAddress(message.from),
      fromOwner: message.from.email.toLowerCase() === ownerEmail,
      text: message.body,
    })
  );
  const sender = testCase.thread.findLast(
    (message) => message.from.email.toLowerCase() !== ownerEmail
  );
  const examples = pickExamples(
    exampleCandidates(testCase),
    sender?.from.email ?? "",
    null
  );
  return draftRequest({
    owner: { email: ownerEmail, name: ownerName(testCase.owner) },
    instructions: testCase.instructions,
    examples,
    thread,
    timeZone: "UTC",
    today: testCase.today,
    signature: null,
    subject: testCase.subject,
  });
};
