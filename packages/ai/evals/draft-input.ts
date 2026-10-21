import { displayName } from "../src/domain/address";
import type { CheckSources } from "../src/domain/check-draft";
import { pickExamples } from "../src/domain/examples";
import type { Address } from "../src/domain/facts";
import { type DraftPrompt, draftPrompt } from "../src/domain/prompt";
import type { DraftCase } from "./draft-case";

export interface DraftInput {
  readonly prompt: DraftPrompt;
  readonly sources: CheckSources;
}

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

export const draftInput = (testCase: DraftCase): DraftInput => {
  const ownerEmail = testCase.owner.email.toLowerCase();
  const thread = testCase.thread.map((message) => ({
    at: message.sentAt,
    from: displayName(message.from),
    fromOwner: message.from.email.toLowerCase() === ownerEmail,
    text: message.body,
  }));
  const sender = testCase.thread.findLast(
    (message) => message.from.email.toLowerCase() !== ownerEmail
  );
  const examples = pickExamples(
    exampleCandidates(testCase),
    sender?.from.email ?? "",
    null
  );
  const owner = { email: ownerEmail, name: ownerName(testCase.owner) };
  return {
    prompt: draftPrompt({
      owner,
      instructions: testCase.instructions,
      examples,
      thread,
      timeZone: "UTC",
      today: testCase.today,
    }),
    sources: {
      offeredTimes: [],
      ownerName: owner.name,
      ownerStatements: [
        testCase.instructions,
        ...thread
          .filter((message) => message.fromOwner)
          .map((message) => message.text),
      ],
      signature: null,
      texts: [
        testCase.subject,
        testCase.instructions,
        ...thread.map((message) => message.text),
        ...examples.map((example) => example.text),
      ],
    },
  };
};
