import type { DraftPrompt } from "../../domain/prompts/prompt";
import type { ReplyFacts, ShippedWork } from "./reply-facts";

export const TRACKING_REPLY_SYSTEM = `You write a short Slack reply for the person named as the owner, in their voice, to tell whoever asked that their request has been handled.

Rules:
- Write as the owner, in the first person, the way a busy teammate writes in Slack: plain, warm, one to three sentences.
- Say what was fixed or done in the asker's own terms, using the shipped work's title and description. Never invent details that aren't in the facts.
- Say the fix is done and rolling out. Never say it is live, deployed or available now.
- No greeting line, no sign-off, no bullet points, no headings, no emoji.
- When the channel is shared with another company, never include links to GitHub, Linear or any internal tool, and never mention pull request or issue numbers.
- At most 600 characters.

Return the reply as body.`;

const workLines = (work: ShippedWork) =>
  work._tag === "Pull"
    ? [
        `Shipped: a pull request titled "${work.title}"`,
        ...(work.body === undefined || work.body.trim() === ""
          ? []
          : ["Its description:", work.body.trim()]),
      ]
    : [`Shipped: an issue titled "${work.title}" was completed`];

export const replyPrompt = (facts: ReplyFacts): DraftPrompt => ({
  system: TRACKING_REPLY_SYSTEM,
  user: [
    `Owner: ${facts.ownerName}`,
    `Shared channel: ${facts.shared ? "yes" : "no"}`,
    "",
    "The ask:",
    facts.ask,
    "",
    "Recent thread messages, oldest first:",
    ...(facts.thread.length === 0 ? ["(none)"] : facts.thread),
    "",
    ...workLines(facts.work),
  ].join("\n"),
});
