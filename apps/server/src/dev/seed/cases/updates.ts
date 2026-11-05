import { MAIL_SUBJECTS } from "@avazal/chat-fixtures/mail-scenarios";
import type { Duration } from "effect";
import { TEST_OWNER } from "../people";
import { type Person, person, type SeedThread } from "../seed-case";

const NOTIFICATION = { "auto-submitted": "auto-generated" };
const NEWSLETTER = {
  "list-unsubscribe": "<https://example.com/unsubscribe>",
  "list-id": "newsletter.example.com",
};

interface UpdateInput {
  readonly ago: Duration.DurationInput;
  readonly from: Person;
  readonly headers?: Readonly<Record<string, string>>;
  readonly subject: string;
  readonly text: string;
  readonly unread?: boolean;
}

const update = ({
  from,
  subject,
  text,
  ago,
  headers = NOTIFICATION,
  unread = false,
}: UpdateInput): SeedThread => ({
  subject,
  triage: "automated",
  headers,
  messages: [{ from, to: [TEST_OWNER], ago, text, unread }],
});

export const UPDATES: readonly SeedThread[] = [
  update({
    from: person("Stripe", "notifications@stripe.com"),
    subject: MAIL_SUBJECTS.stripePayout,
    ago: "210 minutes",
    unread: true,
    text: "Your payout of $18,420.00 is on the way to your bank account ending in 4410. It should arrive on Tue, Oct 21.\n\nThis payout covers 42 charges from Oct 11 to Oct 17.",
  }),
  update({
    from: person("Linear", "digest@linear.app"),
    subject: MAIL_SUBJECTS.weeklyDigest,
    ago: "1 day",
    text: "12 issues completed, 3 in review and 5 started this week.",
  }),
  update({
    from: person("Vercel", "notifications@vercel.com"),
    subject: MAIL_SUBJECTS.vercelDeploy,
    ago: "27 hours",
    text: "Production deployment of main at 4fe70a1 is ready.",
  }),
  update({
    from: person("Lenny's Newsletter", "lenny@substack.com"),
    subject: MAIL_SUBJECTS.pricingNewsletter,
    ago: "2 days",
    headers: NEWSLETTER,
    text: "This week: how the best teams run pricing, with lessons from 40 companies.",
  }),
  update({
    from: person("Meridian Freight", "reports@meridianfreight.com"),
    subject: "Pilot usage report, week 6",
    ago: "52 hours",
    text: "Pilot usage is up 18% on last week across both depots.",
  }),
  update({
    from: person("Harbor PM Billing", "billing@harborpm.com"),
    subject: "Invoice 1042 paid",
    ago: "3 days",
    text: "We received your payment of $6,000.00 for invoice 1042.",
  }),
  update({
    from: person("Cedar Ventures", "updates@cedarventures.com"),
    subject: "Cedar Ventures Q3 letter",
    ago: "77 hours",
    headers: NEWSLETTER,
    text: "Portfolio highlights from Q3 and what we're watching into next year.",
  }),
  update({
    from: person("GitHub", "noreply@github.com"),
    subject: "Dependabot alerts for avazal/core",
    ago: "80 hours",
    text: "2 moderate alerts were resolved automatically this week.",
  }),
  update({
    from: person("Google Workspace", "workspace-noreply@google.com"),
    subject: "Your October invoice is available",
    ago: "4 days",
    text: "Your October invoice of $84.00 for 7 users is available.",
  }),
  update({
    from: person("AWS Billing", "billing@aws.amazon.com"),
    subject: "AWS cost anomaly detected",
    ago: "110 hours",
    text: "S3 spend is up $42 compared with the previous week.",
  }),
  update({
    from: person("Mercury", "hello@mercury.com"),
    subject: "Your September statement is ready",
    ago: "6 days",
    text: "Your September statement for checking ending 4410 is ready.",
  }),
  update({
    from: person("Gusto", "no-reply@gusto.com"),
    subject: "Payroll processed for Oct 15",
    ago: "7 days",
    text: "Payroll for Oct 15 has been processed for 7 employees.",
  }),
  update({
    from: person("Notion", "notify@makenotion.com"),
    subject: "Updates in Avazal workspace",
    ago: "8 days",
    text: "Sam edited Pilot playbook and 3 other pages.",
  }),
  update({
    from: person("Calendly", "notifications@calendly.com"),
    subject: "New event: Intro call with Harbor PM",
    ago: "10 days",
    text: "A new event has been scheduled for Thu, Oct 9 at 3:00 PM.",
  }),
  update({
    from: person("Loom", "notifications@loom.com"),
    subject: "Your video got 5 new views",
    ago: "11 days",
    text: "Avazal pilot walkthrough got 5 new views this week.",
  }),
  update({
    from: person("Slack", "feedback@slack.com"),
    subject: "Missed activity in Avazal",
    ago: "12 days",
    text: "You have 4 mentions in #pilots.",
  }),
  update({
    from: person("Product Hunt", "hello@producthunt.com"),
    subject: "Top products this week",
    ago: "13 days",
    headers: NEWSLETTER,
    text: "The top products launched this week.",
  }),
  update({
    from: person("Cloudflare", "noreply@cloudflare.com"),
    subject: "avazal.com renews in 30 days",
    ago: "14 days",
    text: "avazal.com renews in 30 days. Auto renew is on.",
  }),
];
