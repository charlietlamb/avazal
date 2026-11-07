import {
  EmailFrame,
  type FrameReserve,
} from "@/components/mail/message/content/email-frame";
import { QuotedToggle } from "@/components/mail/message/content/quoted-toggle";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function MessageHtml({
  body: { email, view, toggleQuoted },
  id,
  reserve,
  title,
}: {
  readonly body: EmailDocumentState;
  readonly id: string;
  readonly reserve: FrameReserve;
  readonly title: string;
}) {
  if (email === null) {
    return (
      <div
        className="relative w-full"
        data-measuring={reserve.kind}
        style={{
          height: reserve.kind === "estimate" ? reserve.height : undefined,
        }}
      >
        <div className="skeleton-block absolute inset-0 rounded-lg" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2.5 [&:has(>[data-measuring])>[data-testid=email-frame]~*]:hidden">
      <EmailFrame
        reserve={reserve}
        srcDoc={email.srcDoc}
        surface={email.surface}
        title={title}
        version={`${id}:${email.version}`}
      />
      {email.hasQuoted ? (
        <QuotedToggle onToggle={toggleQuoted} shown={view.showQuoted} />
      ) : null}
    </div>
  );
}
