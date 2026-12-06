import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import { SOURCE_KINDS, type SourceKind } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";

type Decide = ServerInput<"links.decide">;

export interface Suggestion {
  readonly chainId: string;
  readonly confidence: number | undefined;
  readonly decide: Omit<Decide, "decision">;
  readonly key: string;
  readonly kind: SourceKind | undefined;
  readonly title: string;
}

const suggestionKeys = {
  all: ["ledger", "suggestions"] as const,
  of: (subject: string) => [...suggestionKeys.all, subject] as const,
};

const kindOf = (subject: string) => {
  const prefix = subject.split(":")[0] ?? "";
  return (SOURCE_KINDS as readonly string[]).includes(prefix)
    ? (prefix as SourceKind)
    : undefined;
};

const workOf = (ref: string) =>
  ledger("work.get", { ref, format: "concise" }).catch(() => undefined);

export const suggestionsOptions = (subject: string) =>
  queryOptions({
    queryKey: suggestionKeys.of(subject),
    queryFn: async (): Promise<readonly Suggestion[]> => {
      const work = await workOf(subject);
      if (work === undefined) {
        return [];
      }
      const mine = new Set([
        subject,
        ...work.members.map((member) => member.subject),
      ]);
      const others = new Map(
        work.suggestions.map((link) => [
          mine.has(link.from) ? link.to : link.from,
          link,
        ])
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
    },
    staleTime: 30_000,
  });

export const decideLinkMutation = () =>
  mutationOptions({
    mutationFn: (input: Decide) => ledger("links.decide", input),
  });
