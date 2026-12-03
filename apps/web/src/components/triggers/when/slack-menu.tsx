import { SLACK_EVENT_WORDS } from "@avazal/schema/ambient/triggers/event-words";
import { ANY, picked, toggle } from "@avazal/schema/ambient/triggers/selection";
import { SlackEvent } from "@avazal/schema/ambient/triggers/trigger";
import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import {
  ChannelGlyph,
  MessagesGlyph,
  PersonGlyph,
  PrivateChannelGlyph,
} from "@/components/triggers/when/when-icons";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { channelsOf, eventsHint, listHint } from "@/triggers/when-labels";
import {
  findSource,
  NEW_SOURCE,
  picksOf,
  togglePick,
  withPicks,
} from "@/triggers/when-values";

export function SlackMenu() {
  const { actions, meta, state } = useWhen();
  const { options } = meta;
  const { names } = options;
  const message = findSource(state.when, "Message");
  const current = message ?? NEW_SOURCE.Message;
  const channels = picksOf(current.conditions, "where");
  const people = picksOf(current.conditions, "from");
  const events = SlackEvent.literals.filter(
    (event) =>
      meta.scope === "personal" ||
      event !== "direct" ||
      (message !== undefined && picked(message.events).includes(event))
  );
  return (
    <PickSub
      className="w-64"
      hint={
        message === undefined ? "" : listHint(channelsOf(message, names), "")
      }
      icon={<SourceMark size={14} tag="Message" />}
      label="Slack"
    >
      <PickSub
        className="w-58"
        hint={
          message === undefined
            ? ""
            : eventsHint(message.events, SLACK_EVENT_WORDS)
        }
        icon={<MessagesGlyph />}
        label="Messages"
      >
        <PickList
          any={{
            checked: message?.events._tag === "Any",
            label: "Any message",
          }}
          onAny={() => actions.put({ ...current, events: ANY })}
          onToggle={(event) =>
            actions.put({
              ...current,
              events: toggle(current.events, event),
            })
          }
          options={events.map((event) => ({
            id: event,
            label: SLACK_EVENT_WORDS[event].label,
          }))}
          picked={message === undefined ? [] : picked(message.events)}
        />
      </PickSub>
      <PickSub
        className="w-62"
        hint={
          message === undefined
            ? ""
            : listHint(channelsOf(message, names), "All")
        }
        icon={<ChannelGlyph />}
        label="Channels"
      >
        <PickList
          any={{
            checked: message !== undefined && channels.length === 0,
            label: "All channels",
          }}
          iconOf={({ locked }) =>
            locked === true ? <PrivateChannelGlyph /> : <ChannelGlyph />
          }
          onAny={() => actions.put(withPicks(current, "where", []))}
          onToggle={(id) => actions.put(togglePick(current, "where", id))}
          options={options.channels}
          picked={channels}
          search="Search channels"
        />
      </PickSub>
      <PickSub
        className="w-62"
        hint={
          message === undefined
            ? ""
            : listHint(people.map(names.person), "Anyone")
        }
        icon={<PersonGlyph />}
        label="People"
      >
        <PickList
          any={{
            checked: message !== undefined && people.length === 0,
            label: "Anyone",
          }}
          iconOf={({ id, image, label }) => (
            <ContactAvatar
              className="rounded-[4px]"
              email={id}
              image={image ?? null}
              name={label}
              size={16}
            />
          )}
          onAny={() => actions.put(withPicks(current, "from", []))}
          onToggle={(id) => actions.put(togglePick(current, "from", id))}
          options={options.people}
          picked={people}
          search="Search people"
        />
      </PickSub>
      <RemoveSource label="Remove Slack trigger" tag="Message" />
    </PickSub>
  );
}
