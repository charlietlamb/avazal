import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import type { WorkState } from "@/ledger/components/state-icon/work-state";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

export const ASIDE_ROW =
  "-mx-2 flex h-8 min-w-0 items-center gap-2 rounded-compact px-2 text-label/4.5 outline-none";

const MAKES_ROOM =
  "transition-opacity group-hover:opacity-0 group-has-focus-visible:opacity-0";

export function AsideRow({
  leading,
  label,
  detail,
  href,
  mono = false,
  state,
  action,
  className,
}: {
  readonly leading: ReactNode;
  readonly label: string;
  readonly detail?: string | undefined;
  readonly href?: string | undefined;
  readonly mono?: boolean | undefined;
  readonly state?: WorkState | undefined;
  readonly action?: ReactNode;
  readonly className?: string | undefined;
}) {
  const makesRoom = action ? MAKES_ROOM : undefined;
  const content = (
    <>
      {leading}
      <TruncatedText
        className={cn(
          "grow basis-0 text-ink",
          mono ? "font-mono text-xs/4" : "font-medium"
        )}
      >
        {label}
      </TruncatedText>
      {state ? (
        <span className={cn("flex", makesRoom)}>
          <StateIcon state={state} />
        </span>
      ) : null}
      {detail ? (
        <TruncatedText
          className={cn("max-w-28 shrink-0 text-ink-faint", makesRoom)}
        >
          {detail}
        </TruncatedText>
      ) : null}
    </>
  );
  const rowClass = cn(
    ASIDE_ROW,
    action
      ? "group-hover:bg-alpha-4 group-has-focus-visible:bg-alpha-4"
      : href && "hover:bg-alpha-4 focus-visible:bg-alpha-4",
    !action && className
  );
  const row = href ? (
    <a className={rowClass} href={href} rel="noreferrer" target="_blank">
      {content}
    </a>
  ) : (
    <div className={rowClass}>{content}</div>
  );
  if (!action) {
    return row;
  }
  return (
    <div className={cn("group relative", className)}>
      {row}
      <div className="absolute inset-y-0 right-0 flex items-center opacity-0 transition-opacity group-hover:opacity-100 group-has-focus-visible:opacity-100">
        {action}
      </div>
    </div>
  );
}
