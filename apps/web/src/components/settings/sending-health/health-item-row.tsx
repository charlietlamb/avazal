import type {
  HealthItem,
  SuppressedRecipient,
} from "@avazal/schema/deliverability";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { CaretRightIcon } from "@phosphor-icons/react";
import { HealthFixPanel } from "@/components/settings/sending-health/health-fix";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";
import { SuppressedList } from "@/components/settings/sending-health/suppressed-list";
import { SettingsRow } from "@/components/settings/settings-row";

function SuppressedTrigger({ count }: { readonly count: number }) {
  return (
    <DisclosureTrigger className="flex items-center gap-1 rounded-sm text-xs leading-4 hover:[&_span]:text-ink focus-visible:[&_span]:text-ink">
      <span className="font-medium text-ink">{count}</span>
      <span className="text-ink-muted">suppressed</span>
      <CaretRightIcon
        aria-hidden="true"
        className="size-3 text-icon transition-transform duration-150 group-data-[panel-open]/disclosure:rotate-90"
        weight="bold"
      />
    </DisclosureTrigger>
  );
}

const laneGap = (laned: boolean) => (laned ? null : undefined);

export function HealthItemRow({
  evidence,
  item,
  laned,
  suppressed,
}: {
  readonly evidence: boolean;
  readonly item: HealthItem;
  readonly laned: boolean;
  readonly suppressed: readonly SuppressedRecipient[];
}) {
  const shownEvidence =
    evidence && item.evidence && item.state !== "not_applicable"
      ? item.evidence
      : null;
  const fix = item.fix && item.state !== "good" ? item.fix : null;
  const mailboxes = new Set(suppressed.map((entry) => entry.mailbox));
  return (
    <Disclosure data-health-item={item.id}>
      <SettingsRow
        action={
          suppressed.length > 0 ? (
            <SuppressedTrigger count={suppressed.length} />
          ) : (
            laneGap(laned)
          )
        }
        description={
          <>
            {item.detail}
            {shownEvidence ? (
              <code className="mt-1 block whitespace-pre-wrap break-words font-mono text-[11px] text-ink-faint leading-4">
                {shownEvidence}
              </code>
            ) : null}
          </>
        }
        status={<HealthStatePill state={item.state} />}
        title={item.title}
      >
        {fix ? <HealthFixPanel fix={fix} state={item.state} /> : null}
        {suppressed.length > 0 ? (
          <DisclosurePanel>
            <SuppressedList
              recipients={suppressed}
              showMailbox={mailboxes.size > 1}
            />
          </DisclosurePanel>
        ) : null}
      </SettingsRow>
    </Disclosure>
  );
}
