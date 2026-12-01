import { EmailFrame } from "@/components/mail/message/content/email-frame";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function MessageHtml({
  body: { email },
  estimate,
  id,
  title,
}: {
  readonly body: EmailDocumentState;
  readonly estimate: number;
  readonly id: string;
  readonly title: string;
}) {
  if (email === null) {
    return (
      <div
        className="relative w-full"
        data-measuring="estimate"
        style={{ height: estimate }}
      >
        <div className="skeleton-block absolute inset-0 rounded-lg" />
      </div>
    );
  }
  return (
    <EmailFrame
      estimate={estimate}
      srcDoc={email.srcDoc}
      surface={email.surface}
      title={title}
      version={`${id}:${email.version}`}
    />
  );
}
