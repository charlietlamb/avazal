import type { DraftId } from "@avazal/schema/mail";
import { ComposeDraft } from "@/components/mail/compose-draft";
import { ComposeEmpty } from "@/components/mail/compose-empty";

export function ComposePane({ draftId }: { readonly draftId: DraftId | null }) {
  return draftId ? <ComposeDraft draftId={draftId} /> : <ComposeEmpty />;
}
