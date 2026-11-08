import {
  type DraftPrompt,
  draftPrompt,
  type PromptInput,
} from "../prompts/prompt";
import type { CheckSources } from "./check-draft";

export interface DraftRequestInput extends PromptInput {
  readonly signature: string | null;
  readonly subject: string;
}

export interface DraftRequest {
  readonly prompt: DraftPrompt;
  readonly sources: CheckSources;
}

export const draftRequest = (input: DraftRequestInput): DraftRequest => ({
  prompt: draftPrompt(input),
  sources: {
    offeredTimes: input.offeredTimes ?? [],
    ownerName: input.owner.name,
    ownerStatements: [
      input.instructions,
      ...input.thread
        .filter((message) => message.fromOwner)
        .map((message) => message.text),
    ],
    signature: input.signature,
    texts: [
      input.subject,
      input.instructions,
      ...input.thread.map((message) => message.text),
      ...input.examples.map((example) => example.text),
    ],
  },
});
