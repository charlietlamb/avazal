import type { DomainHealth } from "@avazal/schema/mail/sending/deliverability";
import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { DomainHealthBlock } from "@/components/settings/sending-health/domain-health-block";
import { RecheckButton } from "@/components/settings/sending-health/recheck-button";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { startGmailConnect } from "@/errors/show-error-toast";
import { PLACEHOLDER_HEALTH } from "@/settings/health-placeholder";
import {
  checkableDomains,
  SENDING_HEALTH_DESCRIPTION,
} from "@/settings/health-view";
import type { SettingsQuery } from "@/settings/settings-query";

function DomainList({
  domains,
}: {
  readonly domains: readonly DomainHealth[];
}) {
  return (
    <div className="flex flex-col gap-10">
      {domains.map((health) => (
        <DomainHealthBlock health={health} key={health.domain} />
      ))}
    </div>
  );
}

function NoDomains() {
  return (
    <EmptyState variant="boxed">
      <EmptyState.Content>
        <EmptyState.Title>No sending domains yet</EmptyState.Title>
        <EmptyState.Description>
          Connect Gmail and Avazal checks the domain you send from.
        </EmptyState.Description>
      </EmptyState.Content>
      <EmptyState.Actions>
        <Button onClick={startGmailConnect} size="mail" variant="brand">
          Connect Gmail
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
}

export function SendingHealthView({
  checking,
  onRecheck,
  query,
}: {
  readonly checking: boolean;
  readonly onRecheck: (domains: readonly string[]) => void;
  readonly query: SettingsQuery<readonly DomainHealth[]>;
}) {
  const checkable = checkableDomains(query.data ?? []);
  return (
    <SettingsSection
      actions={
        checkable.length > 0 ? (
          <RecheckButton
            checking={checking}
            onClick={() => onRecheck(checkable)}
          />
        ) : undefined
      }
      description={SENDING_HEALTH_DESCRIPTION}
      section="sending-health"
    >
      <SettingsQueryState
        noun="sending health"
        placeholder={<DomainHealthBlock health={PLACEHOLDER_HEALTH} />}
        query={query}
      >
        {(domains) =>
          domains.length === 0 ? (
            <NoDomains />
          ) : (
            <DomainList domains={domains} />
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
