import type { Category } from "@avazal/schema/mail";
import {
  type ContactData,
  contact,
  INBOX,
  message,
  type ThreadData,
} from "@/mail/fixtures/build";
import { charlie, stripe } from "@/mail/fixtures/contacts";

interface UpdateInput {
  readonly body: readonly string[];
  readonly category?: Category;
  readonly from: ContactData;
  readonly id: string;
  readonly sentAt: string;
  readonly snippet: string;
  readonly subject: string;
}

const update = ({
  id,
  from,
  subject,
  snippet,
  body,
  sentAt,
  category = "updates",
}: UpdateInput): ThreadData => ({
  id: `thr_${id}`,
  subject,
  category,
  triage: "update",
  status: INBOX,
  participants: [from, charlie],
  messages: [
    message({
      id: `msg_${id}`,
      threadId: `thr_${id}`,
      from,
      to: [charlie],
      sentAt,
      snippet,
      body,
    }),
  ],
});

const stripePayout: ThreadData = {
  ...update({
    id: "stripe_payout",
    from: stripe,
    subject: "Payout of $18,420.00 is on the way",
    snippet: "Arrives Oct 21",
    sentAt: "2025-10-18T08:31:00Z",
    body: [
      "Your payout of $18,420.00 is on the way to your bank account ending in 4410. It should arrive on Tue, Oct 21.",
      "This payout covers 42 charges from Oct 11 to Oct 17.",
    ],
  }),
  keyFacts: [
    { label: "Amount", value: "$18,420.00" },
    { label: "Arrives", value: "Tue, Oct 21" },
    { label: "Covers", value: "Oct 11 – 17 · 42 charges" },
  ],
  skipSuggestion: "Stripe payouts",
};

export const UPDATES: readonly ThreadData[] = [
  stripePayout,
  update({
    id: "linear_digest",
    from: contact("Linear", "digest@linear.app"),
    subject: "Weekly digest for Avazal",
    snippet: "12 issues completed, 3 in review",
    sentAt: "2025-10-17T14:00:00Z",
    body: ["12 issues completed, 3 in review and 5 started this week."],
  }),
  update({
    id: "vercel_deploy",
    from: contact("Vercel", "notifications@vercel.com"),
    subject: "Deployment ready for avazal",
    snippet: "Production · main · 4fe70a1",
    sentAt: "2025-10-17T11:24:00Z",
    body: ["Production deployment of main at 4fe70a1 is ready."],
  }),
  update({
    id: "lenny_pricing",
    from: contact("Lenny's Newsletter", "lenny@substack.com"),
    subject: "How the best teams run pricing",
    snippet: "Not opened in 6 weeks",
    sentAt: "2025-10-16T13:00:00Z",
    body: [
      "This week: how the best teams run pricing, with lessons from 40 companies.",
    ],
  }),
  update({
    id: "meridian_usage",
    from: contact("Meridian Freight", "reports@meridianfreight.com"),
    subject: "Pilot usage report, week 6",
    snippet: "Usage up 18% on last week",
    sentAt: "2025-10-16T08:00:00Z",
    category: "customers",
    body: ["Pilot usage is up 18% on last week across both depots."],
  }),
  update({
    id: "harbor_invoice",
    from: contact("Harbor PM Billing", "billing@harborpm.com"),
    subject: "Invoice 1042 paid",
    snippet: "Payment of $6,000.00 received",
    sentAt: "2025-10-15T17:20:00Z",
    category: "customers",
    body: ["We received your payment of $6,000.00 for invoice 1042."],
  }),
  update({
    id: "cedar_letter",
    from: contact("Cedar Ventures", "updates@cedarventures.com"),
    subject: "Cedar Ventures Q3 letter",
    snippet: "Portfolio highlights and what we're watching",
    sentAt: "2025-10-15T12:00:00Z",
    category: "investors",
    body: [
      "Portfolio highlights from Q3 and what we're watching into next year.",
    ],
  }),
  update({
    id: "github_security",
    from: contact("GitHub", "noreply@github.com"),
    subject: "Dependabot alerts for avazal/core",
    snippet: "2 moderate alerts resolved",
    sentAt: "2025-10-15T09:45:00Z",
    body: ["2 moderate alerts were resolved automatically this week."],
  }),
  update({
    id: "google_workspace",
    from: contact("Google Workspace", "workspace-noreply@google.com"),
    subject: "Your October invoice is available",
    snippet: "$84.00 for 7 users",
    sentAt: "2025-10-14T07:00:00Z",
    body: ["Your October invoice of $84.00 for 7 users is available."],
  }),
  update({
    id: "aws_billing",
    from: contact("AWS Billing", "billing@aws.amazon.com"),
    subject: "AWS cost anomaly detected",
    snippet: "S3 spend up $42 this week",
    sentAt: "2025-10-13T18:10:00Z",
    body: ["S3 spend is up $42 compared with the previous week."],
  }),
  update({
    id: "mercury_statement",
    from: contact("Mercury", "hello@mercury.com"),
    subject: "Your September statement is ready",
    snippet: "Checking ••4410",
    sentAt: "2025-10-12T10:00:00Z",
    body: ["Your September statement for checking ending 4410 is ready."],
  }),
  update({
    id: "gusto_payroll",
    from: contact("Gusto", "no-reply@gusto.com"),
    subject: "Payroll processed for Oct 15",
    snippet: "7 employees paid",
    sentAt: "2025-10-11T16:00:00Z",
    body: ["Payroll for Oct 15 has been processed for 7 employees."],
  }),
  update({
    id: "notion_digest",
    from: contact("Notion", "notify@makenotion.com"),
    subject: "Updates in Avazal workspace",
    snippet: "Sam edited Pilot playbook",
    sentAt: "2025-10-10T09:30:00Z",
    body: ["Sam edited Pilot playbook and 3 other pages."],
  }),
  update({
    id: "calendly_booking",
    from: contact("Calendly", "notifications@calendly.com"),
    subject: "New event: Intro call with Harbor PM",
    snippet: "Thu, Oct 9 at 3:00 PM",
    sentAt: "2025-10-08T12:00:00Z",
    body: ["A new event has been scheduled for Thu, Oct 9 at 3:00 PM."],
  }),
  update({
    id: "loom_views",
    from: contact("Loom", "notifications@loom.com"),
    subject: "Your video got 5 new views",
    snippet: "Avazal pilot walkthrough",
    sentAt: "2025-10-07T15:00:00Z",
    body: ["Avazal pilot walkthrough got 5 new views this week."],
  }),
  update({
    id: "slack_digest",
    from: contact("Slack", "feedback@slack.com"),
    subject: "Missed activity in Avazal",
    snippet: "4 mentions in #pilots",
    sentAt: "2025-10-06T08:00:00Z",
    body: ["You have 4 mentions in #pilots."],
  }),
  update({
    id: "product_hunt",
    from: contact("Product Hunt", "hello@producthunt.com"),
    subject: "Top products this week",
    snippet: "Not opened in 4 weeks",
    sentAt: "2025-10-05T07:00:00Z",
    body: ["The top products launched this week."],
  }),
  update({
    id: "domain_renewal",
    from: contact("Cloudflare", "noreply@cloudflare.com"),
    subject: "avazal.com renews in 30 days",
    snippet: "Auto renew is on",
    sentAt: "2025-10-04T06:00:00Z",
    body: ["avazal.com renews in 30 days. Auto renew is on."],
  }),
];
