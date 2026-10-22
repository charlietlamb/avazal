import { ComposeForm } from "@/components/mail/compose-form";
import type { ComposeSender } from "@/components/mail/compose-from-row";
import { ComposeSaved } from "@/components/mail/compose-saved";
import type { ComposeTarget } from "@/mail/mail-search";
import { useMailUiSelect } from "@/mail/use-mail-ui";

export function ComposePane({
  backLabel,
  compose,
  sender,
}: {
  readonly backLabel: string;
  readonly compose: ComposeTarget;
  readonly sender: ComposeSender | null;
}) {
  const session = useMailUiSelect((state) => state.compose);
  if (compose === "new" || compose === session.adopted) {
    return (
      <ComposeForm
        backLabel={backLabel}
        draft={null}
        key={`new:${session.count}`}
        prefill={session.prefill}
        sender={sender}
      />
    );
  }
  return (
    <ComposeSaved
      backLabel={backLabel}
      id={compose}
      key={compose}
      sender={sender}
    />
  );
}
