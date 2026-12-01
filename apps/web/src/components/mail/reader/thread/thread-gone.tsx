import type { ThreadRow } from "@avazal/schema/mail/ai";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { ReaderBar } from "@/components/mail/reader/reader-bar";
import { MailLink } from "@/components/mail/shell/mail-link";
import type { MailTarget } from "@/mail/state/mail-navigation";

const INBOX: MailTarget = { thread: undefined };

export function ThreadGone({ row }: { readonly row: ThreadRow | null }) {
  return (
    <>
      <ReaderBar subject={row?.subject} />
      <div className="flex flex-1 items-center justify-center pb-16">
        <div
          className="flex w-80 flex-col items-center gap-1.5 text-center"
          data-design="thread-gone"
        >
          <h2 className="font-semibold text-ink text-title tracking-title">
            This thread is no longer in Gmail
          </h2>
          <p className="text-ink-muted text-label leading-4.5">
            It was deleted or archived from another device.
          </p>
          <MailLink
            className={cn(
              buttonVariants({ size: "mail", variant: "hairline" }),
              "mt-1.5 font-medium"
            )}
            go={INBOX}
          >
            Back to inbox
          </MailLink>
        </div>
      </div>
    </>
  );
}
