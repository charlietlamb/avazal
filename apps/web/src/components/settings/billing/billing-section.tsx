import type { BillingAccount } from "@avazal/schema/billing";
import { useQuery } from "@tanstack/react-query";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { allowanceText, FEATURE_COPY, usedText } from "@/settings/billing-view";
import { billingQuery } from "@/settings/settings-queries";

const PLACEHOLDER: BillingAccount = {
  plan: { id: "plan", name: "Loading plan" },
  usage: (["emails", "classifications", "drafts"] as const).map((feature) => ({
    feature,
    used: 0,
    limit: null,
  })),
};

function BillingRows({ account }: { readonly account: BillingAccount }) {
  return (
    <>
      <SettingsGroup title="Plan">
        <SettingsList>
          <SettingsRow
            description={
              account.plan === null
                ? "Your workspace isn't on a plan yet."
                : "Free, with unlimited use while Avazal is in early access."
            }
            status={
              <span className="text-[13px] text-ink-secondary leading-5">
                Current plan
              </span>
            }
            title={account.plan?.name ?? "No plan"}
          />
        </SettingsList>
      </SettingsGroup>
      <SettingsGroup
        description="What your workspace used in the last 30 days."
        title="Usage"
      >
        <SettingsList>
          {account.usage.map((usage) => (
            <SettingsRow
              action={
                <span className="text-[13px] text-ink-secondary leading-5">
                  {allowanceText(usage)}
                </span>
              }
              description={FEATURE_COPY[usage.feature].description}
              key={usage.feature}
              status={
                <span className="font-medium text-[13px] text-ink tabular-nums leading-5">
                  {usedText(usage)}
                </span>
              }
              title={FEATURE_COPY[usage.feature].title}
            />
          ))}
        </SettingsList>
      </SettingsGroup>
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
        placeholder={<BillingRows account={PLACEHOLDER} />}
        query={billing}
      >
        {(account) => <BillingRows account={account} />}
      </SettingsQueryState>
    </SettingsSection>
  );
}
