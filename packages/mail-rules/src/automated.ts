export interface AutomatedFacts {
  readonly from: { readonly email: string };
  readonly gmailLabels: readonly string[];
  readonly headers: Readonly<Record<string, string>>;
}

interface Labelled {
  readonly providerLabels: readonly string[];
}

export const isFromOwner = (message: Labelled) =>
  message.providerLabels.includes("SENT");

const SPAM_OR_TRASH = ["SPAM", "TRASH"];

export const inSpamOrTrash = (message: Labelled) =>
  message.providerLabels.some((label) => SPAM_OR_TRASH.includes(label));

type RuleName =
  | "gmail_category"
  | "list_unsubscribe"
  | "list_id"
  | "bulk_precedence"
  | "auto_submitted"
  | "auto_response_suppress"
  | "mailing_service"
  | "no_reply_sender";

const AUTOMATED_CATEGORIES = new Set([
  "CATEGORY_PROMOTIONS",
  "CATEGORY_SOCIAL",
  "CATEGORY_UPDATES",
  "CATEGORY_FORUMS",
]);

const BULK_PRECEDENCE = new Set(["bulk", "list", "junk"]);

const MAILING_SERVICE_HEADERS = [
  "feedback-id",
  "x-ses-outgoing",
  "x-mailgun-sid",
  "x-sg-eid",
  "x-mc-user",
  "x-campaign",
] as const;

const NO_REPLY_LOCAL_PART =
  /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|notifications?|mailer-daemon|postmaster)([+-].*)?$/;

const hasHeader = (facts: AutomatedFacts, name: string) =>
  (facts.headers[name] ?? "").trim() !== "";

const headerValue = (facts: AutomatedFacts, name: string) =>
  (facts.headers[name] ?? "").trim().toLowerCase();

const localPart = (email: string) => email.split("@")[0] ?? "";

const RULES: readonly {
  readonly name: RuleName;
  readonly matches: (facts: AutomatedFacts) => boolean;
}[] = [
  {
    name: "gmail_category",
    matches: (facts) =>
      facts.gmailLabels.some((label) => AUTOMATED_CATEGORIES.has(label)),
  },
  {
    name: "list_unsubscribe",
    matches: (facts) => hasHeader(facts, "list-unsubscribe"),
  },
  { name: "list_id", matches: (facts) => hasHeader(facts, "list-id") },
  {
    name: "bulk_precedence",
    matches: (facts) => BULK_PRECEDENCE.has(headerValue(facts, "precedence")),
  },
  {
    name: "auto_submitted",
    matches: (facts) =>
      hasHeader(facts, "auto-submitted") &&
      headerValue(facts, "auto-submitted") !== "no",
  },
  {
    name: "auto_response_suppress",
    matches: (facts) => hasHeader(facts, "x-auto-response-suppress"),
  },
  {
    name: "mailing_service",
    matches: (facts) =>
      MAILING_SERVICE_HEADERS.some((name) => hasHeader(facts, name)),
  },
  {
    name: "no_reply_sender",
    matches: (facts) =>
      NO_REPLY_LOCAL_PART.test(localPart(facts.from.email.toLowerCase())),
  },
];

export const automatedRule = (facts: AutomatedFacts): RuleName | undefined =>
  RULES.find((rule) => rule.matches(facts))?.name;
