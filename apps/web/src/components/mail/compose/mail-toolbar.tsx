import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import type { ReactNode } from "react";
import { ComposerToolbar } from "@/components/chat/composer/toolbar/composer-toolbar";
import { AttachButton } from "@/components/mail/compose/attach-button";
import { MailSend } from "@/components/mail/compose/mail-send";

export function MailToolbar({
  blocked,
  children,
  notice,
  onAttach,
  onSchedule,
  onSend,
  sending,
}: {
  readonly blocked: boolean;
  readonly children?: ReactNode;
  readonly notice: string | null;
  readonly onAttach: (files: readonly File[]) => void;
  readonly onSchedule: (at: Date) => void;
  readonly onSend: () => void;
  readonly sending: boolean;
}) {
  return (
    <ComposerToolbar className="h-10 gap-0.5 px-1.5 pb-1.5">
      <AttachButton onFiles={onAttach} />
      {children}
      <ComposerFrame.Spacer />
      <p
        aria-live="polite"
        className="min-w-0 truncate pr-2.5 text-ink-muted text-xs leading-4"
      >
        {notice}
      </p>
      <MailSend
        blocked={blocked}
        onSchedule={onSchedule}
        onSend={onSend}
        sending={sending}
      />
    </ComposerToolbar>
  );
}
