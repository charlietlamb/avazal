import type { PromptRef } from "@avazal/triggers/schema/prompt";
import { keyedLinks } from "../agent/agent-message";
import { ME } from "./destinations";
import {
  CHANNEL_GONE,
  NO_BOT,
  NOT_IN_CHANNEL,
  REINSTALL,
  SOURCE_PRIVATE,
} from "./slack-sender";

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
  [
    SOURCE_PRIVATE,
    "The message was in a private or externally shared channel, so Avazal won't repost it in another channel",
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

export const problemMessage = ({
  destination,
  name,
  note,
  reason,
  refs = [],
  url,
}: Problem) => {
  const { links, key } = keyedLinks();
  const channel = refs.find(({ id }) => id === destination)?.label;
  const hint = HINTS.get(reason);
  return {
    links,
    event: {
      event: "Trigger couldn't post",
      to: "owner",
      link: key({ url, label: "open the trigger" }),
      problem: {
        trigger: name,
        note,
        postsTo:
          destination === ME ? "the owner's DMs" : `#${channel ?? destination}`,
        reason,
        ...(hint === undefined ? {} : { hint }),
      },
    },
  };
};
