import type { SourceKind } from "@/ledger/api/contract/source";

export type DemoSource = SourceKind | "gmail" | "granola";

export interface DemoPerson {
  readonly id: string;
  readonly image: string;
  readonly name: string;
}

export interface DemoEvent {
  readonly action: string;
  readonly text: string;
  readonly time: string;
  readonly who: DemoPerson;
}

export interface DemoResolution {
  readonly event: DemoEvent;
  readonly line: string;
  readonly summary: string;
}

export interface DemoAsk {
  readonly age: string;
  readonly cause: string;
  readonly exit: string;
  readonly history: readonly DemoEvent[];
  readonly id: string;
  readonly place: string;
  readonly question: string;
  readonly resolution?: DemoResolution;
  readonly source: DemoSource;
  readonly title: string;
  readonly who: DemoPerson;
}

const person = (name: string): DemoPerson => ({
  id: `per_${name.toLowerCase()}`,
  image: `/demo/people/${name.toLowerCase()}.avif`,
  name,
});

const dan = person("Dan");
const ines = person("Ines");
const sarah = person("Sarah");
export const YOU = person("Charlie");

const customer = {
  id: "rate-limit",
  title: "Latchline’s rate-limit issue is fixed",
  exit: "Clears when Latchline gets a reply",
  source: "slack",
  place: "# latchline",
  age: "4m",
  who: ines,
  cause: "Customer follow-up",
  question:
    "Latchline confirmed the fix on their side. Can you tell them it’s ready to go?",
  history: [
    {
      who: dan,
      action: "verified the fix",
      text: "Latchline’s requests are succeeding again. No rate-limit errors since the rollout.",
      time: "10:46 AM",
    },
  ],
  resolution: {
    event: {
      who: ines,
      action: "replied in Slack",
      text: "I let Latchline know they’re clear to retry.",
      time: "now",
    },
    line: "Cleared when Ines replied to Latchline",
    summary: "Ines replied",
  },
} as const satisfies DemoAsk;

const security = {
  id: "security",
  title: "Morrow Grid’s security sign-off",
  exit: "Clears when you reply to the email",
  source: "gmail",
  place: "Security review",
  age: "18m",
  who: sarah,
  cause: "Signature blocked",
  question:
    "can you confirm where their data will be stored? It’s the last item before Friday’s signature.",
  history: [
    {
      who: ines,
      action: "linked the deal",
      text: "Legal approved the terms. Data residency is the only open question.",
      time: "10:32 AM",
    },
  ],
} as const satisfies DemoAsk;

const hiring = {
  id: "hiring",
  title: "Make Maya an offer?",
  exit: "Clears when you record your decision",
  source: "granola",
  place: "Hiring debrief",
  age: "42m",
  who: ines,
  cause: "Decision by tomorrow",
  question: "Maya has another offer deadline tomorrow. Can we make ours today?",
  history: [
    {
      who: dan,
      action: "in the hiring debrief",
      text: "Strong yes from the panel. She’ll own the integrations rollout.",
      time: "10:08 AM",
    },
  ],
} as const satisfies DemoAsk;

const release = {
  id: "release",
  title: "Custom domains are live",
  exit: "Clears when you send the release update",
  source: "github",
  place: "Web release",
  age: "1h",
  who: dan,
  cause: "Release deployed",
  question:
    "three customers were waiting on this. Can you send them the update?",
  history: [
    {
      who: dan,
      action: "shipped the release",
      text: "Custom domains, automatic SSL, and domain redirects are live in production.",
      time: "9:50 AM",
    },
  ],
} as const satisfies DemoAsk;

const payment = {
  id: "payment",
  title: "Kilnworks’ $24,000 renewal declined",
  exit: "Clears when the payment goes through",
  source: "stripe",
  place: "Payments",
  age: "2h",
  who: sarah,
  cause: "Payment failed",
  question:
    "their card was declined and access pauses Friday. Can you email their CFO before the retry?",
  history: [
    {
      who: sarah,
      action: "linked the account",
      text: "Stripe retries in 2 days. Kilnworks is our third-largest account.",
      time: "8:50 AM",
    },
  ],
} as const satisfies DemoAsk;

export const DEMO_ASKS = [
  customer,
  security,
  hiring,
  release,
  payment,
] as const;
