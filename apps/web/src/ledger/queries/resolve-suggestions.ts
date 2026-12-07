import type { SuggestedRef } from "@/ledger/api/contract/event";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import type { SourceKind } from "@/ledger/api/contract/source";

export type LinkPair = Omit<ServerInput<"links.decide">, "decision">;

type SuggestionLink =
  | {
      readonly params: { readonly chainId: string };
      readonly to: "/chains/$chainId";
    }
  | {
      readonly params: { readonly eventId: string };
      readonly to: "/events/$eventId";
    };

export interface SuggestionPlace {
  readonly id: string;
  readonly key: string;
  readonly kind: SourceKind | undefined;
  readonly link: SuggestionLink;
  readonly title: string;
}

export interface Suggestion extends SuggestionPlace {
  readonly confidence: number | undefined;
  readonly decide: LinkPair;
}

export const resolveSuggestions = async (
  links: readonly SuggestedRef[],
  mine: ReadonlySet<string>,
  placeOf: (ref: string) => Promise<SuggestionPlace | undefined>
): Promise<readonly Suggestion[]> => {
  const others = new Map(
    links.map((link) => [mine.has(link.from) ? link.to : link.from, link])
  );
  const found = await Promise.all(
    [...others].map(async ([other, { from, to, rel, confidence }]) => {
      const place = await placeOf(other);
      return place === undefined
        ? []
        : [{ ...place, confidence, decide: { from, to, rel } }];
    })
  );
  return [
    ...new Map(
      found.flat().map((suggestion) => [suggestion.id, suggestion])
    ).values(),
  ];
};
