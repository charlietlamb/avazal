import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { slackChannelIdOf } from "@/triggers/ledger-channels";
import { isPlaceToken, PLACES } from "@/triggers/places";
import { personOptions } from "@/triggers/trigger-fields";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useTriggerFields } from "@/triggers/use-trigger-meta";
import type { WhenNames } from "@/triggers/when-labels";

export interface WhenOption<Id extends string = string> {
  readonly id: Id;
  readonly image?: string | null;
  readonly label: string;
  readonly locked?: boolean;
}

const unknownChannelName = (id: string, ledger: boolean) =>
  ledger ? slackChannelIdOf(id) : "channel";

const noWhenChannels = (_scope: TriggerScope) => null;

export function useWhenOptions(scope: TriggerScope) {
  const { channels, people } = useTriggerFields(scope);
  const backend = useTriggersBackend();
  const repositories = backend.useRepositories();
  const useWhenChannels = backend.useWhenChannels ?? noWhenChannels;
  const recorded = useWhenChannels(scope);
  const channelOptions =
    recorded ??
    channels.map(
      (channel): WhenOption => ({
        id: channel.id,
        label: channel.name ?? "channel",
        locked: channel.kind === "private",
      })
    );
  const personChoices = personOptions({ people });
  const labelIn = (options: readonly WhenOption[], id: string) =>
    options.find((option) => option.id === id)?.label;
  const names: WhenNames = {
    channel: (id) =>
      labelIn(channelOptions, id) ??
      (isPlaceToken(id)
        ? PLACES[id].label
        : unknownChannelName(id, recorded !== null)),
    person: (value) => labelIn(personChoices, value) ?? "someone",
    repository: (id) => labelIn(repositories, id) ?? "a repository",
  };
  return {
    channels: channelOptions,
    names,
    people: personChoices,
    repositories,
  };
}

export type WhenOptions = ReturnType<typeof useWhenOptions>;
