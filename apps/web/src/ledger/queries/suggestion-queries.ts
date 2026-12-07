import { queryOptions } from "@tanstack/react-query";
import type { SuggestedRef } from "@/ledger/api/contract/event";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";

type Decide = ServerInput<"links.decide">;
export type LinkPair = Omit<Decide, "decision">;
export type LinkDecision = Decide["decision"];

export interface Suggestion {
  readonly chainId: string;
  readonly confidence: number | undefined;
  readonly decide: LinkPair;
  readonly key: string;
  readonly kind: SourceKind | undefined;
  readonly title: string;
}

export const suggestionKeys = ["ledger", "suggestions"] as const;

const kindOf = (subject: string) => {
  const prefix = subject.split(":")[0] ?? "";
  return (SOURCE_KINDS as readonly string[]).includes(prefix)
    ? (prefix as SourceKind)
    : undefined;
};

const workOf = (ref: string) =>
  ledger("work.get", { ref, format: "concise" }).catch(() => undefined);

const resolved = async (
  links: readonly SuggestedRef[],
  mine: ReadonlySet<string>
): Promise<readonly Suggestion[]> => {
  const others = new Map(
    links.map((link) => [mine.has(link.from) ? link.to : link.from, link])
  );
  const found = await Promise.all(
    [...others].map(async ([other, link]) => {
      const target = await workOf(other);
      return target === undefined
        ? []
        : [
            {
              chainId: target.item.id,
              confidence: link.confidence,
              decide: { from: link.from, to: link.to, rel: link.rel },
              key: target.key,
              kind: kindOf(other),
              title: target.title,
            },
          ];
    })
  );
  return found.flat();
};

export const chainSuggestionsOptions = (chainId: string) =>
  queryOptions({
    queryKey: [...suggestionKeys, "chain", chainId],
    queryFn: async (): Promise<readonly Suggestion[]> => {
      const work = await workOf(chainId);
      return work === undefined
        ? []
        : resolved(
            work.suggestions,
            new Set(work.members.map((member) => member.subject))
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
    queryFn: () =>
      resolved(
        event.suggestions ?? [],
        new Set([event.id, event.subject, thread])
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
