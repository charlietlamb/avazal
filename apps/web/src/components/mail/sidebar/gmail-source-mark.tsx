import { SourceMark } from "@/components/shell/source-mark";
import { gmailSearchUrl } from "@/mail/threads/thread-error";

export function GmailSourceMark({
  account,
  subject,
}: {
  readonly account: string | null;
  readonly subject: string;
}) {
  return (
    <SourceMark
      className="size-7"
      label="Open in Gmail"
      onOpen={() =>
        window.open(gmailSearchUrl(account, subject), "_blank", "noopener")
      }
    >
      <svg aria-hidden="true" className="size-3.5" viewBox="0 0 16 16">
        <path
          className="fill-current transition-colors group-hover/source:fill-source-gmail group-focus-visible/source:fill-source-gmail"
          d="M1.5 4.25A1.25 1.25 0 0 1 3.4 3.2L8 6.6l4.6-3.4a1.25 1.25 0 0 1 1.9 1.05V12a1 1 0 0 1-1 1H12V6.7L8 9.6 4 6.7V13H2.5a1 1 0 0 1-1-1Z"
        />
      </svg>
    </SourceMark>
  );
}
