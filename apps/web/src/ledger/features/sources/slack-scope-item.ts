import { plural } from "@avazal/ui/lib/text/plural";
import { isRecording, type SlackChannel } from "@/ledger/api/contract/slack";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

const SHARED_REASON = "Shared with another workspace, can’t be recorded";

const metaOf = (channel: SlackChannel) => {
  if (channel.shared) {
    return { meta: "Shared", locked: SHARED_REASON };
  }
  return channel.memberCount === undefined
    ? {}
    : { meta: plural(channel.memberCount, "member") };
};

const slackScopeItem = (channel: SlackChannel): ScopeItem => ({
  id: channel.id,
  name: channel.name,
  glyph: "#",
  selected: isRecording(channel),
  ...metaOf(channel),
});

export const slackScopeItems = (channels: readonly SlackChannel[]) =>
  channels
    .map(slackScopeItem)
    .toSorted(
      (a, b) => Number(a.locked !== undefined) - Number(b.locked !== undefined)
    );
