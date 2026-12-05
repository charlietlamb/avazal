import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import {
  type SlackChannel,
  SlackChannelPage,
  SlackStart,
} from "@/ledger/api/contract/slack";
import { showsSampleData } from "@/ledger/api/ledger";

const slackKey = ["ledger", "slack"] as const;

async function postSlack(
  path: string,
  body: Record<string, string | boolean | undefined>,
  signal?: AbortSignal
) {
  const response = await fetch(`/api/ledger/v1/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Slack ${path} failed`);
  }
  return response.json();
}

export const startSlack = async () =>
  Schema.decodeUnknownSync(SlackStart)(await postSlack("slack/start", {}));

async function listChannels(sourceId: string, signal: AbortSignal) {
  const items: SlackChannel[] = [];
  let cursor: string | undefined;
  do {
    const page = Schema.decodeUnknownSync(SlackChannelPage)(
      await postSlack(
        "sources.slack.channels.list",
        { sourceId, cursor },
        signal
      )
    );
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return { items };
}

export const slackChannelsOptions = (sourceId: string) =>
  queryOptions({
    queryKey: [...slackKey, "channels", sourceId],
    queryFn: ({ signal }) =>
      showsSampleData ? { items: [] } : listChannels(sourceId, signal),
  });

export interface SlackChannelChoice {
  readonly channel: string;
  readonly name: string;
  readonly selected: boolean;
}

export const setSlackChannelMutation = (sourceId: string) =>
  mutationOptions({
    mutationKey: [...slackKey, "channels", sourceId, "set"],
    mutationFn: async ({ channel, selected }: SlackChannelChoice) => {
      await postSlack("sources.slack.channels.set", {
        sourceId,
        channel,
        selected,
      });
    },
  });
