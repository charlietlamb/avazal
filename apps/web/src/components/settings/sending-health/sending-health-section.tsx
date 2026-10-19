import { DomainHealthBlock } from "@/components/settings/sending-health/domain-health-block";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { usePermissionResult } from "@/settings/use-permission-result";
import { useSendingHealth } from "@/settings/use-sending-health";

export function SendingHealthSection() {
  const { query, recheck, postmaster } = useSendingHealth();
  usePermissionResult();
  const setUp = postmaster.mutate;
  return (
    <SettingsSection
      description="Whether receivers can trust mail from your domains, and exactly what to change when they can't."
      section="sending-health"
    >
      <SettingsQueryState noun="sending health" query={query} rows={3}>
        {(domains) =>
          domains.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 rounded-[10px] border border-border border-dashed px-6 py-10 text-center">
              <p className="font-medium text-[13px] text-ink leading-5">
                No sending domains yet
              </p>
              <p className="max-w-xs text-ink-muted text-xs leading-4">
                Connect Gmail and Avazal checks the domain you send from.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-10">
              {domains.map((health) => {
                const mine = recheck.variables === health.domain;
                const settingUp = postmaster.variables === health.domain;
                return (
                  <DomainHealthBlock
                    checking={mine && recheck.isPending}
                    failed={mine && recheck.isError}
                    health={health}
                    key={health.domain}
                    onPostmaster={() => setUp(health.domain)}
                    onRecheck={() => recheck.mutate(health.domain)}
                    postmasterBusy={settingUp && postmaster.isPending}
                    postmasterFailed={settingUp && postmaster.isError}
                  />
                );
              })}
            </div>
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
