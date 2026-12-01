import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function OriginalToggle({
  body: { email, view, toggleOriginal },
}: {
  readonly body: EmailDocumentState;
}) {
  if (!email?.adapted) {
    return null;
  }
  return (
    <button
      aria-pressed={view.original}
      className="ml-auto shrink-0 cursor-pointer text-ink-faint text-xs leading-4 hover:text-ink-muted"
      onClick={toggleOriginal}
      type="button"
    >
      {view.original ? "Fit to theme" : "Show original"}
    </button>
  );
}
