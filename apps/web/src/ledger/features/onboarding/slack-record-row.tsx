import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { pillClass } from "@avazal/ui/lib/pill";
import type { SlackChannel } from "@/ledger/api/contract/slack";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { RecordChip } from "@/ledger/features/onboarding/record-chip";
import { RecordRow } from "@/ledger/features/onboarding/record-row";
import { ScopeList } from "@/ledger/features/sources/scope-list";
import { slackScopeItem } from "@/ledger/features/sources/slack-scope-item";

const TITLE = "Slack channels";

export function SlackRecordRow({
  channels,
  chosen,
  onChange,
}: {
  readonly channels?: readonly SlackChannel[];
  readonly chosen: readonly string[];
  readonly onChange: (ids: readonly string[]) => void;
}) {
  if (channels === undefined) {
    return <RecordRow kind="slack" loading title={TITLE} />;
  }
  const picked = new Set(chosen);
  return (
    <RecordRow
      kind="slack"
      meta={`${chosen.length} of ${channels.length}`}
      title={TITLE}
    >
      {channels
        .filter(({ id }) => picked.has(id))
        .map((channel) => (
          <RecordChip
            key={channel.id}
            onRemove={() => onChange(chosen.filter((id) => id !== channel.id))}
            removeLabel={`Remove #${channel.name}`}
          >
            # {channel.name}
          </RecordChip>
        ))}
      <Popover>
        <PopoverTrigger className={pillClass({ variant: "action" })}>
          <Icon glyph={plusGlyph} size={10} />
          Add channel
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="flex w-70 flex-col gap-1 p-1"
          side="bottom"
        >
          <ScopeList
            chosen={picked}
            dense
            disabled={false}
            items={channels.map(slackScopeItem)}
            noun="channels"
            onToggle={({ id }, selected) =>
              onChange(
                selected ? [...chosen, id] : chosen.filter((c) => c !== id)
              )
            }
          />
        </PopoverContent>
      </Popover>
    </RecordRow>
  );
}
