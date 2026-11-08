import type {
  HealthItem,
  SuppressedRecipient,
} from "@avazal/schema/mail/sending/deliverability";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { cn } from "@avazal/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { HealthFixBody } from "@/components/settings/sending-health/health-fix";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";
import { SuppressedList } from "@/components/settings/sending-health/suppressed-list";

const HEADER =
  "flex min-h-12 w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-left";

function RowHeader({
  children,
  expandable,
}: {
  readonly children: ReactNode;
  readonly expandable: boolean;
}) {
  if (!expandable) {
    return <div className={HEADER}>{children}</div>;
  }
  return (
    <DisclosureTrigger
      className={cn(
        HEADER,
        "cursor-pointer transition-colors duration-150 hover:bg-alpha-4 focus-visible:bg-alpha-4"
      )}
    >
      {children}
    </DisclosureTrigger>
  );
}

export function HealthItemRow({
  caretLane,
  defaultOpen,
  evidence,
  item,
  suppressed,
}: {
  readonly caretLane: boolean;
  readonly defaultOpen: boolean;
  readonly evidence: boolean;
  readonly item: HealthItem;
  readonly suppressed: readonly SuppressedRecipient[];
}) {
  const shownEvidence =
    evidence && item.evidence && item.state !== "not_applicable"
      ? item.evidence
      : null;
  const fix = item.fix && item.state !== "good" ? item.fix : null;
  const expandable = fix !== null || suppressed.length > 0;
  const mailboxes = new Set(suppressed.map((entry) => entry.mailbox));
  return (
    <Disclosure
      data-health-item={item.id}
      defaultOpen={expandable && defaultOpen}
      render={<li />}
    >
      <RowHeader expandable={expandable}>
        <span className="flex min-w-0 flex-1 basis-48 flex-col">
          <span className="text-ink-secondary text-label leading-5">
            {item.title}
          </span>
          <span className="text-ink-faint text-xs leading-4">
            {item.detail}
            {shownEvidence ? (
              <span className="wrap-anywhere mt-0.5 block whitespace-pre-line">
                {shownEvidence}
              </span>
            ) : null}
          </span>
        </span>
        {suppressed.length > 0 ? (
          <span className="shrink-0 text-ink-muted text-xs tabular-nums leading-4">
            {suppressed.length} suppressed
          </span>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-2.5">
          <HealthStatePill state={item.state} />
          {expandable ? (
            <CaretRightIcon
              aria-hidden="true"
              className="size-3 text-ink-subtle transition-transform duration-150 group-data-[panel-open]/disclosure:rotate-90 group-data-[panel-open]/disclosure:text-ink-faint"
            />
          ) : null}
          {caretLane && !expandable ? (
            <span aria-hidden="true" className="size-3" />
          ) : null}
        </span>
      </RowHeader>
      {expandable ? (
        <DisclosurePanel className="flex flex-col gap-3 px-4 pb-3.5">
          {fix ? <HealthFixBody fix={fix} /> : null}
          {suppressed.length > 0 ? (
            <SuppressedList
              recipients={suppressed}
              showMailbox={mailboxes.size > 1}
            />
          ) : null}
        </DisclosurePanel>
      ) : null}
    </Disclosure>
  );
}
