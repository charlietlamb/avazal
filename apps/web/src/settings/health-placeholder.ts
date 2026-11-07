import type {
  DomainHealth,
  HealthItem,
} from "@avazal/schema/mail/sending/deliverability";

const row = (
  id: HealthItem["id"],
  title: string,
  detail: string
): HealthItem => ({ id, state: "good", title, detail, evidence: "" });

export const PLACEHOLDER_HEALTH: DomainHealth = {
  domain: "your-domain.com",
  state: "good",
  items: [
    row("spf", "SPF", "Google Workspace is allowed to send for this domain."),
    row("dkim", "DKIM", "Mail is signed with this domain's own key."),
    row("dmarc", "DMARC", "Receivers know what to do with mail that fails."),
    row(
      "bounce_rate",
      "Bounce rate",
      "Almost every address you send to exists."
    ),
    row(
      "policy_rejections",
      "Policy rejections",
      "No receiver rejected your mail as spam or for policy in 30 days."
    ),
  ],
  ramps: [],
  warmUp: false,
  suppressed: [],
  checkedAt: new Date(0),
};
