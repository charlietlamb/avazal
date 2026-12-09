import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import { ChannelGlyph } from "@/components/triggers/when/when-icons";
import { canToggleLedgerChannel } from "@/triggers/ledger-slack-selection";
import { ledgerChannelsSummary } from "@/triggers/when-labels";
import {
  findSource,
  NEW_SOURCE,
  picksOf,
  togglePick,
  withPicks,
} from "@/triggers/when-values";

const ANY_CHANNEL = "Any channel";

export function LedgerSlackMenu() {
  const { actions, meta, state } = useWhen();
  const { channels, names } = meta.options;
  const message = findSource(state.when, "Message");
  const current = message ?? NEW_SOURCE.Message;
  const hint =
    message === undefined
      ? ""
      : (ledgerChannelsSummary(message, names) ?? ANY_CHANNEL);
  const picked = picksOf(current.conditions, "where");
  const available = new Set(channels.map(({ id }) => id));
  const options = [
    ...picked
      .filter((id) => !available.has(id))
      .map((id) => ({
        id,
        label: `Unavailable channel · ${names.channel(id)}`,
      })),
    ...channels,
  ];
  return (
    <PickSub
      className="w-64"
      hint={hint}
      icon={<SourceMark size={14} tag="Message" />}
      label="Slack"
    >
      <PickSub
        className="w-62"
        hint={hint}
        icon={<ChannelGlyph />}
        label="Channels"
      >
        <PickList
          any={{
            checked: message !== undefined && picked.length === 0,
            icon: <ChannelGlyph />,
            label: ANY_CHANNEL,
          }}
          iconOf={() => <ChannelGlyph />}
          isDisabled={(id) => !canToggleLedgerChannel(picked, id)}
          limit={options.length}
          onAny={() => actions.put(withPicks(current, "where", []))}
          onToggle={(id) => actions.put(togglePick(current, "where", id))}
          options={options}
          picked={picked}
          search="Search channels"
        />
      </PickSub>
      <RemoveSource label="Remove Slack trigger" tag="Message" />
    </PickSub>
  );
}
