import { Suspense } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { showsSampleData } from "@/ledger/api/ledger";
import { SuggestedLinks } from "@/ledger/features/suggestions/suggested-links";

const threadOf = (event: EventView) => {
  const parent = event.data?.parent;
  return typeof parent === "string" ? parent : event.subject;
};

export function EventSuggestions({ event }: { readonly event: EventView }) {
  return showsSampleData ? null : (
    <Suspense>
      <SuggestedLinks subject={threadOf(event)} />
    </Suspense>
  );
}
