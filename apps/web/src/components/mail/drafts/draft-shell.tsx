import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { ArrowBendUpLeftIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { ComposerSpacer } from "@/components/chat/composer/frame/composer-spacer";
import { ComposerToolbar } from "@/components/chat/composer/toolbar/composer-toolbar";
import { MailSend } from "@/components/mail/compose/mail-send";
import { DraftHeader } from "@/components/mail/drafts/draft-header";
import { REPLY_CHIP } from "@/components/mail/drafts/reply-mode-menu";
import { replyName } from "@/mail/drafts/draft-view";

const NOTHING = () => undefined;

export function DraftShell({
  action,
  children,
  detail,
  note,
}: {
  readonly action: ReactNode;
  readonly children: ReactNode;
  readonly detail: ThreadDetail;
  readonly note: string | null;
}) {
  return (
    <section
      aria-label="Draft"
      className={COMPOSER_CARD}
      data-design="composer"
    >
      <DraftHeader
        lead={
          <span className={REPLY_CHIP}>
            <ArrowBendUpLeftIcon className="size-3.5 text-ink-muted" />
            Reply
          </span>
        }
        summary={`to ${replyName(detail)}`}
      >
        {action}
      </DraftHeader>
      <div className="max-w-190 px-3.5 pt-2 pb-1.5">{children}</div>
      <ComposerToolbar className="h-10 gap-0.5 px-1.5 pb-1.5">
        <ComposerSpacer />
        <p
          aria-live="polite"
          className="min-w-0 truncate pr-2.5 text-ink-muted text-xs leading-4"
        >
          {note}
        </p>
        <MailSend
          blocked
          onSchedule={NOTHING}
          onSend={NOTHING}
          sending={false}
        />
      </ComposerToolbar>
    </section>
  );
}
