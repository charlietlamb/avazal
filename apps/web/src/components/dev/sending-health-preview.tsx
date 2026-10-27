import type { DomainHealth } from "@avazal/schema/deliverability";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Link } from "@tanstack/react-router";
import {
  SENDING_HEALTH_STATES,
  type SendingHealthState,
} from "@/components/dev/dev-states";
import { sendingHealthFixture } from "@/components/dev/sending-health-fixtures";
import { SettingsPreviewFrame } from "@/components/dev/settings-preview-frame";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { DomainHealthBlock } from "@/components/settings/sending-health/domain-health-block";
import { RecheckButton } from "@/components/settings/sending-health/recheck-button";
import { SettingsSection } from "@/components/settings/settings-section";
import { PLACEHOLDER_HEALTH } from "@/settings/health-placeholder";
import { SENDING_HEALTH_DESCRIPTION } from "@/settings/health-view";

const NOOP = () => undefined;

function Block({ health }: { readonly health: DomainHealth }) {
  return (
    <DomainHealthBlock
      checking={false}
      failed={false}
      health={health}
      onPostmaster={NOOP}
      onWarmUp={NOOP}
      postmasterBusy={false}
      postmasterFailed={false}
      warmUpBusy={false}
    />
  );
}

function Body({ state }: { readonly state: SendingHealthState }) {
  const domains = sendingHealthFixture(state);
  if (domains === null) {
    return (
      <SkeletonScope>
        <Block health={PLACEHOLDER_HEALTH} />
      </SkeletonScope>
    );
  }
  if (domains.length === 0) {
    return (
      <EmptyState variant="boxed">
        <EmptyState.Content>
          <EmptyState.Title>No sending domains yet</EmptyState.Title>
          <EmptyState.Description>
            Connect Gmail and Avazal checks the domain you send from.
          </EmptyState.Description>
        </EmptyState.Content>
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-10">
      {domains.map((health) => (
        <Block health={health} key={health.domain} />
      ))}
    </div>
  );
}

export function SendingHealthPreview({
  state,
}: {
  readonly state: SendingHealthState;
}) {
  return (
    <>
      <SettingsPreviewFrame>
        <SettingsSection
          actions={<RecheckButton checking={false} onClick={NOOP} />}
          description={SENDING_HEALTH_DESCRIPTION}
          section="sending-health"
        >
          <Body state={state} />
        </SettingsSection>
      </SettingsPreviewFrame>
      <nav
        aria-label="Preview states"
        className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-1 overflow-x-auto rounded-lg bg-raised p-1 shadow-menu"
      >
        {SENDING_HEALTH_STATES.map((option) => (
          <Link
            aria-current={option === state ? "page" : undefined}
            className="shrink-0 rounded-md px-2 py-1 text-ink-muted text-xs hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink"
            key={option}
            search={{ state: option }}
            to="/dev/sending-health"
          >
            {option}
          </Link>
        ))}
        <ThemeToggle />
      </nav>
    </>
  );
}
