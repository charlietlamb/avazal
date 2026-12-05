import { infiniteQueryOptions, mutationOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { SlackChannelPage, SlackStart } from "@/ledger/api/contract/slack";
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

export const slackChannelsOptions = (sourceId: string) =>
  infiniteQueryOptions({
    queryKey: [...slackKey, "channels", sourceId],
    queryFn: async ({ pageParam, signal }) =>
      showsSampleData
        ? { items: [] }
        : Schema.decodeUnknownSync(SlackChannelPage)(
            await postSlack(
              "sources.slack.channels.list",
              { sourceId, cursor: pageParam },
              signal
            )
          ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  });

export const setSlackChannelMutation = (sourceId: string) =>
  mutationOptions({
    mutationFn: async (input: {
      readonly channel: string;
      readonly selected: boolean;
    }) => {
      await postSlack("sources.slack.channels.set", { sourceId, ...input });
    },
  });
