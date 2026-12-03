import type { GithubRepositoryId } from "@avazal/schema/ambient/triggers/github-when";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { useQuery } from "@tanstack/react-query";
import { githubRepositoriesQuery } from "@/tasks/api/github-connection";
import { isPlaceToken, PLACES } from "@/triggers/places";
import { personOptions } from "@/triggers/trigger-fields";
import { useTriggerFields } from "@/triggers/use-trigger-meta";
import type { WhenNames } from "@/triggers/when-labels";

export interface WhenOption<Id extends string = string> {
  readonly id: Id;
  readonly image?: string | null;
  readonly label: string;
  readonly locked?: boolean;
}

const NO_REPOSITORIES: readonly WhenOption<GithubRepositoryId>[] = [];

export function useWhenOptions(scope: TriggerScope) {
  const { channels, people } = useTriggerFields(scope);
  const repositories =
    useQuery({
      ...githubRepositoriesQuery,
      select: (choices): readonly WhenOption<GithubRepositoryId>[] =>
        choices.map(({ id, name }) => ({ id, label: name })),
    }).data ?? NO_REPOSITORIES;
  const channelOptions = channels.map(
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
      (isPlaceToken(id) ? PLACES[id].label : "channel"),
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
