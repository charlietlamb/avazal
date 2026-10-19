import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";

const STEP = cn(
  buttonVariants({ size: "mail-icon", variant: "ghost" }),
  "aria-disabled:pointer-events-none aria-disabled:opacity-40"
);

export function StepLink({
  label,
  target,
  children,
}: {
  readonly label: string;
  readonly target: string | null;
  readonly children: ReactNode;
}) {
  return (
    <MailLink
      aria-disabled={target === null}
      aria-label={label}
      className={STEP}
      go={{ thread: target ?? undefined }}
    >
      {children}
    </MailLink>
  );
}
