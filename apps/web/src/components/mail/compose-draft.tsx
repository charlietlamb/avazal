import type { DraftId } from "@avazal/schema/mail";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ComposeEmpty } from "@/components/mail/compose-empty";
import { ComposeForm } from "@/components/mail/compose-form";
import { composeQuery } from "@/mail/mail-queries";

export function ComposeDraft({ draftId }: { readonly draftId: DraftId }) {
  const { data: draft } = useSuspenseQuery(composeQuery(draftId));
  return draft ? (
    <ComposeForm draft={draft} key={draft.id} />
  ) : (
    <ComposeEmpty />
  );
}
