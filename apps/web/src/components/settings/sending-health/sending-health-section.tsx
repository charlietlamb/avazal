import type { DomainHealth } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { useQuery } from "@tanstack/react-query";
import { DomainHealthBlock } from "@/components/settings/sending-health/domain-health-block";
import { RecheckButton } from "@/components/settings/sending-health/recheck-button";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { permissionToast } from "@/errors/connect-copy";
import { startGmailConnect } from "@/errors/show-error-toast";
import { PLACEHOLDER_HEALTH } from "@/settings/health-placeholder";
import {
  checkableDomains,
  failedRechecks,
  SENDING_HEALTH_DESCRIPTION,
} from "@/settings/health-view";
import { sendingHealthQuery } from "@/settings/settings-queries";
import {
  type ConnectFailure,
  useConnectResultToast,
} from "@/settings/use-connect-result-toast";
import { useSendingHealthActions } from "@/settings/use-sending-health";

const NOOP = () => undefined;

const postmasterResultToast = ({ error }: ConnectFailure) =>
  permissionToast(error, "postmaster");

function DomainList({
  actions,
  domains,
}: {
  readonly actions: ReturnType<typeof useSendingHealthActions>;
  readonly domains: readonly DomainHealth[];
}) {
  const { recheck, postmaster, warmUp } = actions;
  const failed = failedRechecks(recheck.variables, recheck.data);
  return (
    <div className="flex flex-col gap-10">
      {domains.map((health) => {
        const settingUp = postmaster.variables === health.domain;
        return (
          <DomainHealthBlock
            checking={
              recheck.isPending &&
              (recheck.variables?.includes(health.domain) ?? false)
            }
            failed={failed.has(health.domain)}
            health={health}
            key={health.domain}
            onPostmaster={() => postmaster.mutate(health.domain)}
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
  const actions = useSendingHealthActions();
  useConnectResultToast(
    "/_authed/settings/sending-health",
    postmasterResultToast
  );
  const checkable = checkableDomains(query.data ?? []);
  return (
    <SettingsSection
      actions={
        checkable.length > 0 ? (
          <RecheckButton
            checking={actions.recheck.isPending}
            onClick={() => actions.recheck.mutate(checkable)}
          />
        ) : undefined
      }
      description={SENDING_HEALTH_DESCRIPTION}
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
          ) : (
            <DomainList actions={actions} domains={domains} />
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
