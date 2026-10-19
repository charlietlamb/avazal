import { EmailFrame, type FrameReserve } from "@/components/mail/email-frame";
import { ImagesHidden } from "@/components/mail/images-hidden";
import { QuotedToggle } from "@/components/mail/quoted-toggle";
import { useEmailDocument } from "@/mail/use-email-document";

export function MessageHtml({
  html,
  id,
  reserve,
  title,
}: {
  readonly html: string;
  readonly id: string;
  readonly reserve: FrameReserve;
  readonly title: string;
}) {
  const { email, view, showImages, toggleQuoted } = useEmailDocument(html);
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
      {email.blockedImages > 0 || view.showImages ? (
        <ImagesHidden
          count={email.blockedImages}
          onShow={view.showImages ? null : showImages}
        />
      ) : null}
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
