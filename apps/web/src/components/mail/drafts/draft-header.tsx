import type { ReactNode } from "react";
import { ReplyModeMenu } from "@/components/mail/drafts/reply-mode-menu";
import type { ReplyRecipientsField } from "@/mail/compose/recipients/use-reply-recipients";

export function DraftHeader({
  children,
  onEditRecipients,
  recipients,
}: {
  readonly children: ReactNode;
  readonly onEditRecipients: () => void;
  readonly recipients: ReplyRecipientsField;
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 pt-1 pr-3 pl-2">
      <ReplyModeMenu
        canChoose={recipients.canChoose}
        mode={recipients.mode}
        onChoose={recipients.choose}
        onEditRecipients={onEditRecipients}
      />
      <p className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
        {recipients.summary}
      </p>
      {children}
    </div>
  );
}
