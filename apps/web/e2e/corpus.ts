import type { Tab } from "./support";

export interface CorpusEmail {
  readonly kind: "html" | "plain";
  readonly slug: string;
  readonly subject: string;
  readonly tab: Tab;
}

export const CORPUS: readonly CorpusEmail[] = [
  {
    slug: "posthog-digest",
    tab: "updates",
    subject: "Your weekly PostHog digest",
    kind: "html",
  },
  {
    slug: "stripe-receipt",
    tab: "updates",
    subject: "Your receipt from Northwind Labs",
    kind: "html",
  },
  {
    slug: "linear-digest",
    tab: "updates",
    subject: "Linear weekly digest: Cycle 42",
    kind: "html",
  },
  {
    slug: "security-alert",
    tab: "updates",
    subject: "Security alert: new sign-in on macOS",
    kind: "html",
  },
  {
    slug: "entity-newsletter",
    tab: "updates",
    subject: "Q&A: Pricing <> Packaging",
    kind: "html",
  },
  {
    slug: "ci-pre-block",
    tab: "updates",
    subject: "Deploy failed: avazal-web main",
    kind: "html",
  },
  {
    slug: "slashy-simple-html",
    tab: "other",
    subject: "Personal Slashy Vid (pls open)",
    kind: "html",
  },
  {
    slug: "personal-plain",
    tab: "other",
    subject: "Dinner on the 28th",
    kind: "plain",
  },
  {
    slug: "gmail-reply-thread",
    tab: "needs_reply",
    subject: "Launch date and depot rollout",
    kind: "html",
  },
  {
    slug: "gmail-forward",
    tab: "needs_reply",
    subject: "Fwd: Northwind diligence list",
    kind: "html",
  },
  {
    slug: "attachments",
    tab: "other",
    subject: "Pilot report and raw export",
    kind: "html",
  },
  {
    slug: "latin1-plain",
    tab: "other",
    subject: "Réunion à Genève",
    kind: "plain",
  },
  {
    slug: "cp1251-html",
    tab: "other",
    subject: "Встреча в четверг",
    kind: "html",
  },
  { slug: "rtl-emoji", tab: "other", subject: "סיכום הפגישה", kind: "html" },
  {
    slug: "multi-paragraph-plain",
    tab: "needs_reply",
    subject: "Board prep notes",
    kind: "plain",
  },
  {
    slug: "hard-wrapped-72",
    tab: "other",
    subject: "Retention policy draft",
    kind: "plain",
  },
  {
    slug: "format-flowed",
    tab: "other",
    subject: "Pricing page notes",
    kind: "plain",
  },
  {
    slug: "format-flowed-delsp",
    tab: "other",
    subject: "Onboarding checklist is live",
    kind: "plain",
  },
  {
    slug: "apple-mail",
    tab: "other",
    subject: "Signed pilot agreement",
    kind: "html",
  },
  {
    slug: "outlook-reply",
    tab: "needs_reply",
    subject: "RE: Security questionnaire",
    kind: "html",
  },
];

export const VISUAL: readonly string[] = [
  "posthog-digest",
  "slashy-simple-html",
  "personal-plain",
  "gmail-reply-thread",
  "multi-paragraph-plain",
  "outlook-reply",
  "linear-digest",
];
