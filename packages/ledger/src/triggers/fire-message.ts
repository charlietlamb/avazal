import type { PromptRef } from "@avazal/triggers/schema/prompt";
import { eventFor } from "./catalogue";
import type { Facts, Ticket } from "./decide";
import { type FireFacts, fireText } from "./fire-text";
import { slackOwnerText } from "./slack-owner-text";
import { type FiredEvent, LINK, slackFacts } from "./trigger-turn";

export interface FireDraft {
  readonly event?: FiredEvent;
  readonly fallback: string;
}

export interface FireDrafts {
  readonly preview?: FireDraft & { readonly sourceId: string };
  readonly text: FireDraft;
}

interface FireMessageInput {
  readonly cause: string;
  readonly facts: Facts;
  readonly link: FireFacts["link"];
  readonly note: string;
  readonly refs: readonly PromptRef[] | undefined;
  readonly tickets: readonly Ticket[];
  readonly toOwner: boolean;
}

export const fireDrafts = ({
  cause,
  facts,
  link,
  note,
  refs,
  tickets,
  toOwner,
}: FireMessageInput): FireDrafts => {
  const repo = facts.repo === undefined ? {} : { repo: facts.repo };
  const event: FiredEvent = {
    event: eventFor(cause)?.label ?? cause,
    to: toOwner ? "owner" : "channel",
    tickets: tickets.map(({ key, title }) => ({ key, title })),
    ...(link === undefined ? {} : { link: LINK }),
    ...repo,
  };
  const slack = toOwner ? facts.slack : undefined;
  if (slack === undefined) {
    return {
      text: {
        event,
        fallback: fireText({
          cause,
          link,
          note,
          tickets,
          refs,
          toOwner,
          ...repo,
        }),
      },
    };
  }
  return {
    text: { fallback: slackOwnerText({ reply: slack.reply }, undefined) },
    ...(slack.sourceId === undefined
      ? {}
      : {
          preview: {
            sourceId: slack.sourceId,
            event: { ...event, slack: slackFacts(slack) },
            fallback: slackOwnerText(slack, link),
          },
        }),
  };
};
