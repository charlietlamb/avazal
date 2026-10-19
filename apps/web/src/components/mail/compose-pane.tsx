import { ComposeForm } from "@/components/mail/compose-form";
import { ComposeSaved } from "@/components/mail/compose-saved";
import type { ComposeTarget } from "@/mail/mail-search";
import { useMailUi } from "@/mail/use-mail-ui";

export function ComposePane({ compose }: { readonly compose: ComposeTarget }) {
  const { state } = useMailUi();
  if (compose === "new" || compose === state.compose.adopted) {
    return <ComposeForm draft={null} key={`new:${state.compose.count}`} />;
  }
  return <ComposeSaved id={compose} key={compose} />;
}
