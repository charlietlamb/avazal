import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { InputOf } from "@/api/contract/operations";
import { ledger } from "@/api/ledger";

export const peopleKeys = {
  all: ["people"] as const,
  list: () => [...peopleKeys.all, "list"] as const,
  detail: (id: string) => [...peopleKeys.all, "detail", id] as const,
  identities: () => [...peopleKeys.all, "identities"] as const,
};

export const peopleOptions = () =>
  queryOptions({
    queryKey: peopleKeys.list(),
    queryFn: () => ledger("people.list", {}),
  });

export const personOptions = (id: string) =>
  queryOptions({
    queryKey: peopleKeys.detail(id),
    queryFn: () => ledger("people.get", { id }),
  });

export const identitiesOptions = () =>
  queryOptions({
    queryKey: peopleKeys.identities(),
    queryFn: () => ledger("identities.list", {}),
  });

export const linkAccountMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.identities(), "link"],
    mutationFn: (input: InputOf<"people.link">) => ledger("people.link", input),
  });

export const dismissSuggestionMutation = () =>
  mutationOptions({
    mutationKey: [...peopleKeys.identities(), "dismiss"],
    mutationFn: (id: string) => ledger("identities.dismiss", { id }),
  });
