import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { pillClass } from "@avazal/ui/lib/pill";
import type { SlackChannel } from "@/ledger/api/contract/slack";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  MoreCount,
  RecordChip,
} from "@/ledger/features/onboarding/record-chip";
import { RecordRow } from "@/ledger/features/onboarding/record-row";
import { ScopeList } from "@/ledger/features/sources/scope-list";
import { withToggled } from "@/ledger/features/sources/scope-selection";
import { slackScopeItems } from "@/ledger/features/sources/slack-scope-item";

const CHIP_LIMIT = 6;
const CHIPS_SHOWN = 4;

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
    return <RecordRow kind="slack" loading />;
  }
  const picked = new Set(chosen);
  const pickedChannels = channels.filter(({ id }) => picked.has(id));
  const shown =
    pickedChannels.length > CHIP_LIMIT
      ? pickedChannels.slice(0, CHIPS_SHOWN)
      : pickedChannels;
  const selectable = channels.filter((channel) => !channel.shared).length;
  return (
    <RecordRow kind="slack" meta={`${chosen.length} of ${selectable}`}>
      {shown.map((channel) => (
        <RecordChip
          key={channel.id}
          onRemove={() => onChange(chosen.filter((id) => id !== channel.id))}
          removeLabel={`Remove #${channel.name}`}
        >
          # {channel.name}
        </RecordChip>
      ))}
      <MoreCount count={pickedChannels.length - shown.length} />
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
            items={slackScopeItems(channels)}
            noun="channels"
            onToggle={(ids, selected) =>
              onChange([...withToggled(chosen, ids, selected)])
            }
          />
        </PopoverContent>
      </Popover>
    </RecordRow>
  );
}
