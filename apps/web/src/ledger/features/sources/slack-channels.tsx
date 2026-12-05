import {
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import { DetailSection } from "@/ledger/features/sources/detail-section";
import { SlackChannelRow } from "@/ledger/features/sources/slack-channel-row";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { slackChannelsOptions } from "@/ledger/queries/slack-queries";

export function SlackChannels({ sourceId }: { readonly sourceId: string }) {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const channels = useSuspenseInfiniteQuery(slackChannelsOptions(sourceId));
  const items = channels.data.pages.flatMap((page) => page.items);
  return (
    <DetailSection title="Channels">
      {items.map((channel) => (
        <SlackChannelRow
          channel={channel}
          key={channel.id}
          manager={session.role !== "member"}
          sourceId={sourceId}
        />
      ))}
      {items.length === 0 ? (
        <div className="text-ink-body text-label/4.5">No public channels</div>
      ) : null}
      {channels.hasNextPage ? (
        <Button
          className="mt-2 self-start rounded-md"
          disabled={channels.isFetchingNextPage}
          onClick={() => channels.fetchNextPage()}
          variant="outline"
        >
          Show more
        </Button>
      ) : null}
    </DetailSection>
  );
}
