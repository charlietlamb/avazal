import { EmailFrame } from "@/components/mail/email-frame";
import { ImagesHidden } from "@/components/mail/images-hidden";
import { QuotedToggle } from "@/components/mail/quoted-toggle";
import { useEmailDocument } from "@/mail/use-email-document";

export function MessageHtml({
  html,
  title,
}: {
  readonly html: string;
  readonly title: string;
}) {
  const { email, view, showImages, toggleQuoted } = useEmailDocument(html);
  if (email === null) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2.5">
      {email.blockedImages > 0 ? (
        <ImagesHidden count={email.blockedImages} onShow={showImages} />
      ) : null}
      <EmailFrame srcDoc={email.srcDoc} surface={email.surface} title={title} />
      {email.hasQuoted ? (
        <QuotedToggle onToggle={toggleQuoted} shown={view.showQuoted} />
      ) : null}
    </div>
  );
}
