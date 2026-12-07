import { plural } from "@avazal/ui/lib/text/plural";
import { isRecording, type SlackChannel } from "@/ledger/api/contract/slack";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

export const slackScopeItem = (channel: SlackChannel): ScopeItem => ({
  id: channel.id,
  name: channel.name,
  glyph: "#",
  selected: isRecording(channel),
  ...(channel.memberCount === undefined
    ? {}
    : { meta: plural(channel.memberCount, "member") }),
});
