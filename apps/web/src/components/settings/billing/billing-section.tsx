import type { BillingAccount } from "@avazal/schema/billing";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { useQuery } from "@tanstack/react-query";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { FEATURE_COPY, limitText, usedText } from "@/settings/billing-view";
import { billingQuery } from "@/settings/settings-queries";

const PLACEHOLDER: BillingAccount = {
  plan: { id: "plan", name: "Loading plan" },
  usage: (["emails", "classifications", "drafts"] as const).map((feature) => ({
    feature,
    used: 0,
    limit: null,
  })),
};

function PlanCard({ plan }: { readonly plan: BillingAccount["plan"] }) {
  return (
    <SettingsCard>
      <SettingsRow
        description={
          plan === null
            ? "Your workspace isn't on a plan yet."
            : "Free, with unlimited use while Avazal is in early access."
        }
        status={
          <span className="flex min-h-11 items-center">
            {plan === null ? null : (
              <StatusPill tone="neutral">Current plan</StatusPill>
            )}
          </span>
        }
        title={plan?.name ?? "No plan"}
      />
    </SettingsCard>
  );
}

function BillingCards({ account }: { readonly account: BillingAccount }) {
  return (
    <>
      <PlanCard plan={account.plan} />
      <SettingsCard title="Usage" trailing="Last 30 days">
        {account.usage.map((usage) => (
          <SettingsRow
            description={FEATURE_COPY[usage.feature].description}
            key={usage.feature}
            status={
              <span className="flex items-baseline gap-1.5">
                <span className="font-medium text-ink text-label tabular-nums leading-5">
                  {usedText(usage)}
                </span>
                <span className="text-ink-subtle text-xs tabular-nums leading-4">
                  {limitText(usage)}
                </span>
              </span>
            }
            title={FEATURE_COPY[usage.feature].title}
          />
        ))}
      </SettingsCard>
    </>
  );
}

export function BillingSection() {
  const billing = useQuery(billingQuery);
  return (
    <SettingsSection
      description="Your plan and what your workspace has used."
      section="billing"
    >
      <SettingsQueryState
        noun="billing"
        placeholder={<BillingCards account={PLACEHOLDER} />}
        query={billing}
      >
        {(account) => <BillingCards account={account} />}
      </SettingsQueryState>
    </SettingsSection>
  );
}
