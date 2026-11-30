import { neutralizeInstructions } from "../prompts/neutralize";
import { localDay } from "../prompts/prompt";
import {
  asData,
  latestBodies,
  type PromptMessage,
} from "../prompts/prompt-thread";

export const ownerToday = (today: Date, timeZone: string) =>
  `Today is ${localDay(today, timeZone)}. The owner is in ${timeZone}.`;

export const latestEmails = (thread: readonly PromptMessage[], count: number) =>
  latestBodies(thread, count).map(
    ({ message, body }) =>
      `<email author="${message.fromOwner ? "owner" : "other"}">\n${asData(neutralizeInstructions(body))}\n</email>`
  );
