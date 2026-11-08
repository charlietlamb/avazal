import { DIALOG_FRAME } from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DialogFailure({
  className,
  reason,
  title,
  ...props
}: Omit<ComponentProps<"div">, "children" | "title"> & {
  readonly reason: string;
  readonly title: string;
}) {
  return (
    <div
      className={cn(DIALOG_FRAME.failure, className)}
      role="alert"
      {...props}
    >
      <span className={DIALOG_FRAME.failureIcon}>
        <svg aria-hidden="true" fill="none" viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M8 4.8v3.8M8 10.9v.1"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.5"
          />
        </svg>
      </span>
      <span className={DIALOG_FRAME.failureText}>
        <span className={DIALOG_FRAME.failureTitle}>{title}</span>
        <span className={DIALOG_FRAME.failureReason}>{reason}</span>
      </span>
    </div>
  );
}
