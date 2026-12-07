import { Suspense } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { showsSampleData } from "@/ledger/api/ledger";
import { SuggestedLinks } from "@/ledger/features/suggestions/suggested-links";
import { SuggestionRow } from "@/ledger/features/suggestions/suggestion-row";
import { eventSuggestionsOptions } from "@/ledger/queries/suggestion-queries";

const threadOf = (event: EventView) => {
  const parent = event.data?.parent;
  return typeof parent === "string" ? parent : event.subject;
};

export function EventSuggestions({ event }: { readonly event: EventView }) {
  if (showsSampleData || !event.suggestions?.length) {
    return null;
  }
  return (
    <Suspense>
      <SuggestedLinks
        query={eventSuggestionsOptions(event, threadOf(event))}
        Row={SuggestionRow}
      />
    </Suspense>
  );
}
