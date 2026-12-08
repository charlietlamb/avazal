import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import { ChannelGlyph } from "@/components/triggers/when/when-icons";
import { channelsOf, listHint } from "@/triggers/when-labels";
import {
  findSource,
  NEW_SOURCE,
  picksOf,
  togglePick,
} from "@/triggers/when-values";

export function LedgerSlackMenu() {
  const { actions, meta, state } = useWhen();
  const { channels, names } = meta.options;
  const message = findSource(state.when, "Message");
  const current = message ?? NEW_SOURCE.Message;
  const places = channelsOf(current, names);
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
      hint={listHint(places, "")}
      icon={<SourceMark size={14} tag="Message" />}
      label="Slack"
    >
      <PickSub
        className="w-62"
        hint={listHint(places, "")}
        icon={<ChannelGlyph />}
        label="Channels"
      >
        <PickList
          iconOf={() => <ChannelGlyph />}
          limit={options.length}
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
