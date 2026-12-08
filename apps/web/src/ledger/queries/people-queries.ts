import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import type { Person } from "@/ledger/api/contract/person";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import { ledger, sample } from "@/ledger/api/ledger";
import { bySource } from "@/ledger/lib/by-source";
import { onDevice } from "@/ledger/lib/on-device";
import { composePeople } from "@/ledger/queries/compose-people";

const DIRECTORY_STALE_MS = 60_000;

export const peopleKeys = {
  all: ["ledger", "people"] as const,
  directory: () => [...peopleKeys.all, "directory"] as const,
  suggestions: () => [...peopleKeys.all, "suggestions"] as const,
  identities: () => [...peopleKeys.all, "identities"] as const,
};

export const peopleOptions = () =>
  queryOptions({
    queryKey: peopleKeys.directory(),
    queryFn: async () => composePeople(await ledger("people.directory", {})),
    ...onDevice(DIRECTORY_STALE_MS),
  });

export const personOf = (
  { items }: { readonly items: readonly Person[] },
  id: string
) => items.find((person) => person.id === id);

export const suggestionsOptions = () =>
  queryOptions({
    queryKey: peopleKeys.suggestions(),
    queryFn: () => ledger("people.suggestions", {}),
  });

export const decideSuggestionMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.suggestions(), "decide"],
    mutationFn: (input: ServerInput<"people.decide">) =>
      ledger("people.decide", input),
  });

export const mergePeopleMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.all, "merge"],
    mutationFn: (input: ServerInput<"people.merge">) =>
      ledger("people.merge", input),
  });

export const unlinkAccountMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.all, "unlink"],
    mutationFn: (input: ServerInput<"people.unlink">) =>
      ledger("people.unlink", input),
  });

export const identitiesOptions = () =>
  queryOptions({
    queryKey: peopleKeys.identities(),
    queryFn: async () => {
      const identities = await sample("identities.list", {});
      return {
        ...identities,
        linked: identities.linked.map((entry) => ({
          ...entry,
          accounts: bySource(entry.accounts),
        })),
      };
    },
  });

export const linkAccountMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.identities(), "link"],
    mutationFn: (input: PendingInput<"identities.link">) =>
      sample("identities.link", input),
  });

export const dismissSuggestionMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.identities(), "dismiss"],
    mutationFn: (id: string) => sample("identities.dismiss", { id }),
  });
