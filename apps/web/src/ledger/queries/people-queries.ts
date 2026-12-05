import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";
import { eventsSearchOptions } from "@/ledger/queries/event-queries";

export const peopleKeys = {
  all: ["ledger", "people"] as const,
  list: (q?: string) => [...peopleKeys.all, "list", q ?? ""] as const,
  detail: (id: string) => [...peopleKeys.all, "detail", id] as const,
  identities: () => [...peopleKeys.all, "identities"] as const,
};

export const peopleOptions = (q?: string) =>
  queryOptions({
    queryKey: peopleKeys.list(q),
    queryFn: () => sample("people.list", { q }),
  });

export const personOptions = (id: string) =>
  queryOptions({
    queryKey: peopleKeys.detail(id),
    queryFn: () => sample("people.get", { id }),
  });

export const personEventsOptions = (personId: string) =>
  eventsSearchOptions({ people: [personId] });

export const identitiesOptions = () =>
  queryOptions({
    queryKey: peopleKeys.identities(),
    queryFn: () => sample("identities.list", {}),
  });

export const linkAccountMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.identities(), "link"],
    mutationFn: (input: PendingInput<"people.link">) =>
      sample("people.link", input),
  });

export const dismissSuggestionMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.identities(), "dismiss"],
    mutationFn: (id: string) => sample("identities.dismiss", { id }),
  });
