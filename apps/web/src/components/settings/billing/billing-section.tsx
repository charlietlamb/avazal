import type { BillingAccount } from "@avazal/schema/billing";
import { Badge } from "@avazal/ui/components/badge/badge";
import { List } from "@avazal/ui/components/list/list";
import { useQuery } from "@tanstack/react-query";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import { billingQuery } from "@/settings/api/settings-queries";
import {
  FEATURE_COPY,
  limitText,
  usedText,
} from "@/settings/billing/billing-view";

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
      <List.Row>
        <List.Content>
          <List.Title>{plan?.name ?? "No plan"}</List.Title>
          <List.Description>
            {plan === null
              ? "Your workspace isn't on a plan yet."
              : "Free, with unlimited use while Avazal is in early access."}
          </List.Description>
        </List.Content>
        <SettingsLane kind="status">
          <span className="flex min-h-11 items-center">
            {plan === null ? null : (
              <Badge variant="status">
                <Badge.Dot tone="neutral" />
                Current plan
              </Badge>
            )}
          </span>
        </SettingsLane>
      </List.Row>
    </SettingsCard>
  );
}

function BillingCards({ account }: { readonly account: BillingAccount }) {
  return (
    <>
      <PlanCard plan={account.plan} />
      <SettingsCard title="Usage" trailing="Last 30 days">
        {account.usage.map((usage) => (
          <List.Row key={usage.feature}>
            <List.Content>
              <List.Title>{FEATURE_COPY[usage.feature].title}</List.Title>
              <List.Description>
                {FEATURE_COPY[usage.feature].description}
              </List.Description>
            </List.Content>
            <SettingsLane kind="status">
              <span className="flex items-baseline gap-1.5">
                <span className="font-medium text-ink text-label tabular-nums leading-5">
                  {usedText(usage)}
                </span>
                <span className="text-ink-subtle text-xs tabular-nums leading-4">
                  {limitText(usage)}
                </span>
              </span>
            </SettingsLane>
          </List.Row>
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
