import type { Selection } from "@avazal/triggers/schema/selection";
import { Array as Arr } from "effect";

type CatalogProvider = "github" | "slack";

interface CatalogEntry {
  readonly pick: string;
  readonly provider?: CatalogProvider;
  readonly ready: boolean;
}

export interface ProviderCatalog<Entry extends CatalogEntry> {
  readonly github: readonly Entry[];
  readonly semanticReady: boolean;
  readonly slack: readonly Entry[];
  readonly source: "catalog";
}

export type WhenCatalog<Entry extends CatalogEntry> =
  | { readonly source: "legacy"; readonly semanticReady: false }
  | ProviderCatalog<Entry>;

export const ledgerWhenCatalog = <Entry extends CatalogEntry>(
  catalog:
    | {
        readonly items: readonly Entry[];
        readonly semanticConditions?: boolean;
      }
    | undefined
): WhenCatalog<Entry> => {
  if (
    catalog === undefined ||
    (catalog.items.length > 0 &&
      !catalog.items.some(({ provider }) => provider !== undefined))
  ) {
    return { source: "legacy", semanticReady: false } as const;
  }

  const available = (provider: CatalogProvider) =>
    catalog.items.filter((entry) => entry.provider === provider && entry.ready);

  return {
    source: "catalog",
    github: available("github"),
    slack: available("slack"),
    semanticReady: catalog.semanticConditions === true,
  } as const;
};

interface CatalogConditions<Condition> {
  readonly conditions: readonly Condition[];
  readonly pick: string;
}

export const conditionsForLedgerEvents = <Condition>(
  available: readonly CatalogConditions<Condition>[],
  picks: readonly string[]
): readonly Condition[] => {
  const events = picks.map((pick) =>
    available.find((event) => event.pick === pick)
  );
  const first = events[0];
  if (first === undefined) {
    return [];
  }
  return first.conditions.filter((condition) =>
    events.every((event) => event?.conditions.includes(condition))
  );
};

export const catalogSelection = <A>(
  selection: Selection<A> | undefined,
  events: readonly A[]
): Selection<A> | undefined => {
  if (selection?._tag !== "Any") {
    return selection;
  }
  return Arr.isNonEmptyReadonlyArray(events)
    ? { _tag: "Only", values: events }
    : undefined;
};
