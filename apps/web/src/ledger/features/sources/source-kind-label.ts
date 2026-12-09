import type { SourceKind } from "@/ledger/api/contract/source";

export const SOURCE_KIND_LABEL: Readonly<Record<SourceKind, string>> = {
  slack: "Slack",
  github: "GitHub",
  linear: "Linear",
  vercel: "Vercel",
  capy: "Capy",
  webhook: "Webhook",
  sentry: "Sentry",
  notion: "Notion",
  stripe: "Stripe",
  intercom: "Intercom",
  pagerduty: "PagerDuty",
  zendesk: "Zendesk",
  gmail: "Gmail",
};
