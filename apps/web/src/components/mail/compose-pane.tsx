import { ComposeForm } from "@/components/mail/compose-form";
import { ComposeSaved } from "@/components/mail/compose-saved";
import type { ComposeTarget } from "@/mail/mail-search";
import { useMailUiSelect } from "@/mail/use-mail-ui";

export function ComposePane({ compose }: { readonly compose: ComposeTarget }) {
  const session = useMailUiSelect((state) => state.compose);
  if (compose === "new" || compose === session.adopted) {
    return (
      <ComposeForm
        draft={null}
        key={`new:${session.count}`}
        prefill={session.prefill}
      />
    );
  }
  return <ComposeSaved id={compose} key={compose} />;
}
