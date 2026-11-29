import {
  type DraftPrompt,
  draftPrompt,
  type PromptInput,
} from "../prompts/prompt";
import { replyLength, replyStyle } from "../replies/reply-style";
import type { CheckSources } from "./check-draft";

export interface DraftRequestInput extends PromptInput {
  readonly signature: string | null;
  readonly subject: string;
}

export interface DraftRequest {
  readonly prompt: DraftPrompt;
  readonly sources: CheckSources;
}

export const draftRequest = (input: DraftRequestInput): DraftRequest => {
  const style = replyStyle(input.examples);
  return {
    prompt: draftPrompt(input),
    sources: {
      length: replyLength(style),
      offeredTimes: input.offeredTimes ?? [],
      ownerName: input.owner.name,
      ownerStatements: [
        input.instructions,
        ...input.thread
          .filter((message) => message.fromOwner)
          .map((message) => message.text),
      ],
      signOff: style.signOff,
      signature: input.signature,
      texts: [
        input.subject,
        input.instructions,
        ...input.thread.map((message) => message.text),
        ...input.examples.map((example) => example.text),
      ],
    },
  };
};
