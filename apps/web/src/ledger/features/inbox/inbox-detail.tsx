import { Suspense } from "react";
import { InboxDetailBody } from "@/ledger/features/inbox/inbox-detail-body";

export function InboxDetail({ ask }: { readonly ask: string | undefined }) {
  return (
    <section className="flex min-w-0 grow basis-0 flex-col max-md:hidden">
      {ask === undefined ? null : (
        <Suspense>
          <InboxDetailBody ask={ask} key={ask} />
        </Suspense>
      )}
    </section>
  );
}
