import { type FixtureEvent, fixtureEvent } from "../../fixtures/fixture-event";

export interface SlackPlace {
  readonly channel: string;
  readonly channelId: string;
  readonly orgId: string;
  readonly team: string;
}

export interface SlackPost {
  readonly author: string;
  readonly key?: string;
  readonly occurredAt: number;
  readonly text: string;
  readonly threadTs?: string;
  readonly ts: string;
}

export const slackMessage = (
  place: SlackPlace,
  { author, key, occurredAt, text, threadTs, ts }: SlackPost
): FixtureEvent => {
  const kind = threadTs === undefined ? "posted" : "replied";
  return {
    ...fixtureEvent(0, "slack", key ?? `slack-${ts}`, occurredAt, {
      type: `slack.message.${kind}`,
      subject: `slack:${place.team}/${place.channelId}/${ts}`,
      actor: `slack:user:${place.team}:${author}`,
      title: `#${place.channel} · ${kind === "posted" ? "message" : "reply"}`,
      text,
      data: {
        channel: place.channel,
        channelId: place.channelId,
        ts,
        displayName: author,
        ...(threadTs ? { threadTs } : {}),
      },
    }),
    orgId: place.orgId,
  };
};
