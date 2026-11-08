import type { ComposeDraftId } from "@avazal/schema/mail/ai";
import { useQuery } from "@tanstack/react-query";
import { ComposeForm } from "@/components/mail/compose/compose-form";
import type { ComposeSender } from "@/components/mail/compose/compose-from-row";
import { ComposeMissing } from "@/components/mail/compose/compose-missing";
import { ReaderNotice } from "@/components/mail/reader/reader-notice";
import { ReaderSkeleton } from "@/components/mail/reader/reader-skeleton";
import { RetryMessage } from "@/components/mail/sending/retry-message";
import { isNotFound } from "@/lib/network/api";
import { composeQuery } from "@/mail/data/mail-queries";

export function ComposeSaved({
  backLabel,
  id,
  sender,
}: {
  readonly backLabel: string;
  readonly id: ComposeDraftId;
  readonly sender: ComposeSender | null;
}) {
  const { data, error } = useQuery(composeQuery(id));
  if (data) {
    return (
      <ComposeForm
        backLabel={backLabel}
        draft={data}
        key={id}
        sender={sender}
      />
    );
  }
  if (isNotFound(error)) {
    return <ComposeMissing />;
  }
  return error ? (
    <ReaderNotice>
      <RetryMessage error={error} subject="this draft" />
    </ReaderNotice>
  ) : (
    <ReaderSkeleton backLabel={backLabel} />
  );
}
