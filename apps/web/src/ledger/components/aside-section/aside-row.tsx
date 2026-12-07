import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import type { WorkState } from "@/ledger/components/state-icon/work-state";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

const ROW =
  "-mx-2 flex h-8 min-w-0 items-center gap-2 rounded-[7px] px-2 text-label/4.5 outline-none";

export function AsideRow({
  leading,
  label,
  detail,
  href,
  mono = false,
  state,
}: {
  readonly leading: ReactNode;
  readonly label: string;
  readonly detail?: string | undefined;
  readonly href?: string | undefined;
  readonly mono?: boolean | undefined;
  readonly state?: WorkState | undefined;
}) {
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
      {state && detail ? <StateIcon state={state} /> : null}
      {detail ? (
        <TruncatedText className="max-w-28 shrink-0 text-ink-faint">
          {detail}
        </TruncatedText>
      ) : null}
    </>
  );
  if (!href) {
    return <div className={ROW}>{content}</div>;
  }
  return (
    <a
      className={cn(ROW, "hover:bg-alpha-4 focus-visible:bg-alpha-4")}
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {content}
    </a>
  );
}
