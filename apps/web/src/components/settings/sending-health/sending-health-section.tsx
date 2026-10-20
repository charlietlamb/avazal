import type { DomainHealth } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { useQuery } from "@tanstack/react-query";
import { DomainHealthBlock } from "@/components/settings/sending-health/domain-health-block";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { startGmailConnect } from "@/errors/show-error-toast";
import { PLACEHOLDER_HEALTH } from "@/settings/health-placeholder";
import { sendingHealthQuery } from "@/settings/settings-queries";
import { usePermissionResult } from "@/settings/use-permission-result";
import { useSendingHealthActions } from "@/settings/use-sending-health";

const NOOP = () => undefined;

function DomainList({
  domains,
}: {
  readonly domains: readonly DomainHealth[];
}) {
  const { recheck, postmaster, warmUp } = useSendingHealthActions();
  return (
    <div className="flex flex-col gap-16">
      {domains.map((health) => {
        const mine = recheck.variables === health.domain;
        const settingUp = postmaster.variables === health.domain;
        return (
          <DomainHealthBlock
            checking={mine && recheck.isPending}
            failed={mine && recheck.isError}
            health={health}
            key={health.domain}
            onPostmaster={() => postmaster.mutate(health.domain)}
            onRecheck={() => recheck.mutate(health.domain)}
            onWarmUp={(enabled) =>
              warmUp.mutate({ domain: health.domain, enabled })
            }
            postmasterBusy={settingUp && postmaster.isPending}
            postmasterFailed={settingUp && postmaster.isError}
            warmUpBusy={
              warmUp.isPending && warmUp.variables?.domain === health.domain
            }
          />
        );
      })}
    </div>
  );
}

export function SendingHealthSection() {
  const query = useQuery(sendingHealthQuery);
  usePermissionResult();
  return (
    <SettingsSection
      description="Whether receivers can trust mail from your domains, and exactly what to change when they can't."
      section="sending-health"
    >
      <SettingsQueryState
        noun="sending health"
        placeholder={
          <DomainHealthBlock
            checking={false}
            failed={false}
            health={PLACEHOLDER_HEALTH}
            onPostmaster={NOOP}
            onRecheck={NOOP}
            onWarmUp={NOOP}
            postmasterBusy={false}
            postmasterFailed={false}
            warmUpBusy={false}
          />
        }
        query={query}
      >
        {(domains) =>
          domains.length === 0 ? (
            <EmptyState
              action={
                <Button onClick={startGmailConnect} size="mail" variant="brand">
                  Connect Gmail
                </Button>
              }
              description="Connect Gmail and Avazal checks the domain you send from."
              title="No sending domains yet"
            />
          ) : (
            <DomainList domains={domains} />
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
