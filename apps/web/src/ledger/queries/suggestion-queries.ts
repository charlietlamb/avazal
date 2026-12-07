import { type QueryClient, queryOptions } from "@tanstack/react-query";
import type { SuggestedRef } from "@/ledger/api/contract/event";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";
import { eventLine } from "@/ledger/features/event/event-line";
import { channelOf } from "@/ledger/features/log/event-channel";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";
import { eventOptions } from "@/ledger/queries/log-queries";
import {
  type LinkPair,
  resolveSuggestions,
  type SuggestionPlace,
} from "@/ledger/queries/resolve-suggestions";

export type {
  LinkPair,
  Suggestion,
} from "@/ledger/queries/resolve-suggestions";
export type LinkDecision = ServerInput<"links.decide">["decision"];

export const suggestionKeys = ["ledger", "suggestions"] as const;

const kindOf = (subject: string) => {
  const prefix = subject.split(":")[0] ?? "";
  return (SOURCE_KINDS as readonly string[]).includes(prefix)
    ? (prefix as SourceKind)
    : undefined;
};

const workOf = (ref: string) =>
  ledger("work.get", { ref, format: "concise" }).catch(() => undefined);

const chainPlace = async (
  ref: string
): Promise<SuggestionPlace | undefined> => {
  const work = await workOf(ref);
  return (
    work && {
      id: work.item.id,
      key: work.key,
      kind: kindOf(ref),
      link: { to: "/chains/$chainId", params: { chainId: work.item.id } },
      title: work.title,
    }
  );
};

const eventPlace = async (
  client: QueryClient,
  ref: string
): Promise<SuggestionPlace | undefined> => {
  const event = await client
    .fetchQuery(eventOptions(ref))
    .catch(() => undefined);
  if (event === undefined) {
    return;
  }
  const channel = channelOf(event);
  return {
    id: event.id,
    key: channel === undefined ? event.subject : `#${channel}`,
    kind: eventSource(event),
    link: { to: "/events/$eventId", params: { eventId: event.id } },
    title: eventLine(event),
  };
};

const placeOf = (client: QueryClient) => async (ref: string) =>
  (await chainPlace(ref)) ??
  (ref.startsWith("evt_") ? eventPlace(client, ref) : undefined);

export const chainSuggestionsOptions = (chainId: string) =>
  queryOptions({
    queryKey: [...suggestionKeys, "chain", chainId],
    queryFn: async ({ client }) => {
      const work = await workOf(chainId);
      return work === undefined
        ? []
        : resolveSuggestions(
            work.suggestions,
            new Set([
              ...work.members.map((member) => member.subject),
              ...work.events.map((event) => event.id),
            ]),
            placeOf(client)
          );
    },
    staleTime: 30_000,
  });

export const eventSuggestionsOptions = (
  event: {
    readonly id: string;
    readonly subject: string;
    readonly suggestions?: readonly SuggestedRef[];
  },
  thread: string
) =>
  queryOptions({
    queryKey: [...suggestionKeys, "event", event.id, event.suggestions],
    queryFn: ({ client }) =>
      resolveSuggestions(
        event.suggestions ?? [],
        new Set([event.id, event.subject, thread]),
        placeOf(client)
      ),
    staleTime: 30_000,
  });

export const decideLinks = (
  links: readonly LinkPair[],
  decision: LinkDecision
) =>
  Promise.all(
    links.map(({ from, to, rel }) =>
      ledger("links.decide", { from, to, rel, decision })
    )
  );
