import type { ComposeDraftId } from "@avazal/schema/mail-ai";
import { useQuery } from "@tanstack/react-query";
import { ComposeForm } from "@/components/mail/compose-form";
import { ComposeMissing } from "@/components/mail/compose-missing";
import { ReaderNotice } from "@/components/mail/reader-notice";
import { ReaderSkeleton } from "@/components/mail/reader-skeleton";
import { RetryMessage } from "@/components/mail/retry-message";
import { isNotFound } from "@/mail/mail-api";
import { composeQuery } from "@/mail/mail-queries";

export function ComposeSaved({ id }: { readonly id: ComposeDraftId }) {
  const { data, error } = useQuery(composeQuery(id));
  if (data) {
    return <ComposeForm draft={data} key={id} />;
  }
  if (isNotFound(error)) {
    return <ComposeMissing />;
  }
  return error ? (
    <ReaderNotice>
      <RetryMessage message="Couldn't load this draft." />
    </ReaderNotice>
  ) : (
    <ReaderSkeleton />
  );
}
