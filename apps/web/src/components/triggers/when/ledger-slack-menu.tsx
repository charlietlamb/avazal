import { SlackMessageEvent } from "@avazal/ledger/schema/trigger";
import { ANY, picked } from "@avazal/triggers/schema/selection";
import { Schema } from "effect";
import { PickItem } from "@/components/triggers/when/pick-item";
import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import {
  BotGlyph,
  ChannelGlyph,
  MessagesGlyph,
} from "@/components/triggers/when/when-icons";
import type { ProviderCatalog } from "@/triggers/ledger-catalog";
import {
  catalogSelection,
  conditionsForLedgerEvents,
} from "@/triggers/ledger-when-catalog";
import { channelsOf, listHint } from "@/triggers/when-labels";
import {
  findSource,
  NEW_SOURCE,
  picksOf,
  toggleFamily,
  togglePick,
} from "@/triggers/when-values";

const isSlackEvent = Schema.is(SlackMessageEvent);

export function LedgerSlackMenu({
  events,
}: {
  readonly events: ProviderCatalog["slack"];
}) {
  const { actions, meta, state } = useWhen();
  const { channels, names } = meta.options;
  const message = findSource(state.when, "Message");
  const current = message ?? NEW_SOURCE.Message;
  const options = events.flatMap(({ family, label, value }) =>
    family === "messages" && isSlackEvent(value) ? [{ id: value, label }] : []
  );
  const selection = catalogSelection(
    message?.events,
    options.map(({ id }) => id)
  );
  const selected = picked(selection ?? ANY);
  const selectedOptions = options.filter(({ id }) => selected.includes(id));
  const conditions = conditionsForLedgerEvents(
    events,
    (selectedOptions.length === 0 ? options : selectedOptions).map(
      ({ id }) => `messages.${id}`
    )
  );
  const places = message === undefined ? [] : channelsOf(message, names);
  if (options.length === 0) {
    return null;
  }
  return (
    <PickSub
      className="w-64"
      hint={listHint(places, "")}
      icon={<SourceMark size={14} tag="Message" />}
      label="Slack"
    >
      <PickSub
        className="w-58"
        hint={listHint(
          selectedOptions.map(({ label }) => label),
          ""
        )}
        icon={<MessagesGlyph />}
        label="Messages"
      >
        <PickList
          onToggle={(event) => {
            const next = toggleFamily(selection, event);
            if (next === undefined) {
              actions.remove("Message");
            } else {
              actions.put({ ...current, events: next });
            }
          }}
          options={options}
          picked={selected}
        />
      </PickSub>
      {message !== undefined && conditions.includes("where") ? (
        <PickSub
          className="w-62"
          hint={listHint(places, "")}
          icon={<ChannelGlyph />}
          label="Channels"
        >
          <PickList
            iconOf={() => <ChannelGlyph />}
            onToggle={(id) => actions.put(togglePick(current, "where", id))}
            options={channels}
            picked={picksOf(current.conditions, "where")}
            search="Search channels"
          />
        </PickSub>
      ) : null}
      {message !== undefined && conditions.includes("bots") ? (
        <PickItem
          checked={message.bots === true}
          icon={<BotGlyph />}
          label="Include bots"
          onToggle={() =>
            actions.put({ ...message, bots: message.bots !== true })
          }
        />
      ) : null}
      <RemoveSource label="Remove Slack trigger" tag="Message" />
    </PickSub>
  );
}
