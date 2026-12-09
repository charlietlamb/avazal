import type { PromptRef } from "@avazal/triggers/schema/prompt";
import { ME } from "./destinations";
import type { FireDraft } from "./fire-message";
import { escapeMrkdwn } from "./fire-text";
import {
  CHANNEL_GONE,
  NO_BOT,
  NOT_IN_CHANNEL,
  REINSTALL,
} from "./slack-sender";
import { LINK } from "./trigger-turn";

export const PROBLEM_REASON = "trigger_broken";

export const PROBLEM_INSTRUCTION =
  "This trigger couldn't post. Tell me what broke and how to fix it, from the problem in the event.";

const HINTS: ReadonlyMap<string, string> = new Map([
  [
    NOT_IN_CHANNEL,
    "The Avazal bot isn't in the channel. Anyone in it can add it with /invite @Avazal",
  ],
  [
    CHANNEL_GONE,
    "The channel is archived, deleted or shared outside the workspace, so the trigger needs another channel",
  ],
  [REINSTALL, "Slack needs reconnecting on the Sources page"],
  [NO_BOT, "Slack needs reconnecting on the Sources page"],
]);

export interface Problem {
  readonly destination: string;
  readonly name: string;
  readonly note: string;
  readonly reason: string;
  readonly refs: readonly PromptRef[] | undefined;
  readonly url: string;
}

export const problemDraft = ({
  destination,
  name,
  note,
  reason,
  refs = [],
  url,
}: Problem): FireDraft & { readonly link: { url: string; label: string } } => {
  const channel = refs.find(({ id }) => id === destination)?.label;
  const hint = HINTS.get(reason);
  const where = destination === ME ? "your DMs" : `<#${destination}>`;
  return {
    link: { url, label: "open the trigger" },
    event: {
      event: "Trigger couldn't post",
      to: "owner",
      link: LINK,
      problem: {
        trigger: name,
        note,
        postsTo:
          destination === ME ? "the owner's DMs" : `#${channel ?? destination}`,
        reason,
        ...(hint === undefined ? {} : { hint }),
      },
    },
    fallback: `your trigger ${escapeMrkdwn(name)} couldn't post to ${where} (\`${escapeMrkdwn(reason)}\`). open it here to check: <${url}|${escapeMrkdwn(name)}>`,
  };
};
