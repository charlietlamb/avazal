export interface StoryPerson {
  readonly avatar: string;
  readonly email: string;
  readonly name: string;
  readonly title: string;
}

export type Relationship =
  | "customer champion"
  | "economic buyer"
  | "investor"
  | "partner"
  | "candidate"
  | "vendor";

export const AVATARS = "/demo/avatars";
export const LOGOS = "/demo/logos";

const avatarOf = (key: string) => `${AVATARS}/${key}.webp`;

const at = (
  key: string,
  name: string,
  email: string,
  title: string
): StoryPerson => ({ name, email, title, avatar: avatarOf(key) });

export const COMPANY = {
  name: "Brindle",
  slug: "brindle",
  domain: "brindle.test",
  pitch: "billing infrastructure for AI startups",
  site: "https://brindle.test",
  docs: "https://docs.brindle.test",
  logo: `${LOGOS}/brindle.svg`,
} as const;

export const BILLING_APP = `${COMPANY.name} Billing`;

export const charlie = at(
  "charlie",
  "Charlie Lamb",
  "charlie@avazal.test",
  "Founder & CEO"
);

const staff = (key: string, name: string, title: string) =>
  at(key, name, `${key}@${COMPANY.domain}`, title);

export const team = {
  maya: staff("maya", "Maya Chen", "Design lead"),
  daniel: staff("daniel", "Daniel Ortiz", "Engineer"),
  priya: staff("priya", "Priya Raman", "Product designer"),
  sarah: staff("sarah", "Sarah Kim", "Customer success"),
  tom: staff("tom", "Tom Becker", "Engineering manager"),
} as const;

const company = (slug: string, name: string, domain: string) => ({
  slug,
  name,
  domain,
  logo: `${LOGOS}/${slug}.svg`,
});

export const COMPANIES = {
  nvidia: company("nvidia", "NVIDIA", "nvidia.com"),
  shopify: company("shopify", "Shopify", "shopify.com"),
  figma: company("figma", "Figma", "figma.com"),
  apple: company("apple", "Apple", "apple.com"),
  microsoft: company("microsoft", "Microsoft", "microsoft.com"),
  google: company("google", "Google", "google.com"),
  amazon: company("amazon", "Amazon", "amazon.com"),
  meta: company("meta", "Meta", "meta.com"),
  openai: company("openai", "OpenAI", "openai.com"),
  anthropic: company("anthropic", "Anthropic", "anthropic.com"),
  notion: company("notion", "Notion", "notion.so"),
  linear: company("linear", "Linear", "linear.app"),
  vercel: company("vercel", "Vercel", "vercel.com"),
  datadog: company("datadog", "Datadog", "datadoghq.com"),
  snowflake: company("snowflake", "Snowflake", "snowflake.com"),
  airbnb: company("airbnb", "Airbnb", "airbnb.com"),
  uber: company("uber", "Uber", "uber.com"),
  spotify: company("spotify", "Spotify", "spotify.com"),
  netflix: company("netflix", "Netflix", "netflix.com"),
  salesforce: company("salesforce", "Salesforce", "salesforce.com"),
  adobe: company("adobe", "Adobe", "adobe.com"),
  atlassian: company("atlassian", "Atlassian", "atlassian.com"),
  stripe: company("stripe", "Stripe", "stripe.com"),
  ramp: company("ramp", "Ramp", "ramp.com"),
  brex: company("brex", "Brex", "brex.com"),
  a16z: company("a16z", "Andreessen Horowitz", "a16z.com"),
  sequoia: company("sequoia", "Sequoia Capital", "sequoiacap.com"),
  cursor: company("cursor", "Cursor", "cursor.com"),
  perplexity: company("perplexity", "Perplexity", "perplexity.ai"),
  huggingface: company("huggingface", "Hugging Face", "huggingface.co"),
  cloudflare: company("cloudflare", "Cloudflare", "cloudflare.com"),
  github: company("github", "GitHub", "github.com"),
  gmail: company("gmail", "Gmail", "gmail.com"),
} as const;

export type CompanyKey = keyof typeof COMPANIES;

export interface StoryContact extends StoryPerson {
  readonly company: CompanyKey;
  readonly employer: CompanyKey;
  readonly key: string;
  readonly relationship: Relationship;
  readonly slackId: string | null;
}

type Entry = readonly [
  name: string,
  employer: CompanyKey,
  title: string,
  relationship: Relationship,
];

const PEOPLE = {
  ana: ["Ana Ruiz", "nvidia", "Director, AI Platform", "customer champion"],
  olive: ["Olive Grant", "nvidia", "VP Finance Operations", "economic buyer"],
  raj: [
    "Raj Malhotra",
    "nvidia",
    "Staff Engineer, Billing",
    "customer champion",
  ],
  keiko: [
    "Keiko Tanaka",
    "nvidia",
    "Security & Compliance Lead",
    "customer champion",
  ],
  nina: [
    "Nina Alvarez",
    "shopify",
    "Director, Revenue Operations",
    "customer champion",
  ],
  marcus: ["Marcus Bell", "shopify", "VP Finance", "economic buyer"],
  ingrid: [
    "Ingrid Solberg",
    "shopify",
    "Data Platform Lead",
    "customer champion",
  ],
  ethan: [
    "Ethan Ross",
    "shopify",
    "Staff Engineer, Bulk Operations",
    "customer champion",
  ],
  ben: ["Ben Carter", "figma", "Head of Platform", "economic buyer"],
  chloe: [
    "Chloe Martin",
    "figma",
    "Engineering Manager, AI",
    "customer champion",
  ],
  helena: [
    "Helena Brooks",
    "apple",
    "Program Manager, Services Infrastructure",
    "customer champion",
  ],
  victor: [
    "Victor Almeida",
    "apple",
    "Director, Procurement",
    "economic buyer",
  ],
  nathan: ["Nathan Cole", "apple", "Privacy Engineer", "customer champion"],
  samir: [
    "Samir Haddad",
    "microsoft",
    "Principal PM, Azure AI",
    "customer champion",
  ],
  beatriz: [
    "Beatriz Costa",
    "microsoft",
    "Senior Procurement Manager",
    "economic buyer",
  ],
  elena: [
    "Elena Petrova",
    "google",
    "Group PM, Cloud AI Billing",
    "customer champion",
  ],
  arjun: [
    "Arjun Mehta",
    "google",
    "Staff Engineer, Vertex AI",
    "customer champion",
  ],
  grace: [
    "Grace Okafor",
    "amazon",
    "Senior Manager, Bedrock Partnerships",
    "partner",
  ],
  lucy: ["Lucy Hart", "amazon", "Partner Solutions Architect", "partner"],
  tomas: [
    "Tomás Reyes",
    "meta",
    "Engineering Manager, Llama API",
    "customer champion",
  ],
  yara: [
    "Yara Mansour",
    "meta",
    "Finance Director, AI Products",
    "economic buyer",
  ],
  hannah: ["Hannah Lee", "openai", "Head of Revenue Systems", "economic buyer"],
  owen: ["Owen Fletcher", "openai", "Billing Engineer", "customer champion"],
  mira: [
    "Mira Kowalski",
    "anthropic",
    "Finance Systems Lead",
    "customer champion",
  ],
  leo: [
    "Leo Fontaine",
    "notion",
    "Head of AI Monetisation",
    "customer champion",
  ],
  sofia: ["Sofia Marin", "notion", "VP Finance", "economic buyer"],
  noor: ["Noor Khalil", "linear", "Customer Success Manager", "vendor"],
  jonah: ["Jonah Park", "vercel", "Solutions Engineer", "vendor"],
  mei: ["Mei Lin", "vercel", "Account Executive", "vendor"],
  aaron: ["Aaron Schultz", "datadog", "Account Executive", "vendor"],
  ellie: ["Ellie Ward", "datadog", "Customer Success Manager", "vendor"],
  layla: [
    "Layla Nasser",
    "snowflake",
    "Partner Manager, Data Cloud",
    "partner",
  ],
  kenji: [
    "Kenji Watanabe",
    "airbnb",
    "Payments Platform Lead",
    "customer champion",
  ],
  carmen: [
    "Carmen Duarte",
    "uber",
    "Director, Developer Platform",
    "economic buyer",
  ],
  erik: [
    "Erik Johansson",
    "spotify",
    "Engineering Director, Platform",
    "customer champion",
  ],
  abby: [
    "Abby Nguyen",
    "netflix",
    "Senior Engineer, Studio Tools",
    "customer champion",
  ],
  rachel: [
    "Rachel Stein",
    "salesforce",
    "VP Partnerships, AppExchange",
    "partner",
  ],
  marco: [
    "Marco Bianchi",
    "adobe",
    "Product Manager, Firefly Platform",
    "customer champion",
  ],
  liam: [
    "Liam O'Connor",
    "atlassian",
    "Head of Marketplace Billing",
    "economic buyer",
  ],
  lena: ["Lena Fischer", "stripe", "Partner Manager", "partner"],
  dev: ["Dev Kapoor", "stripe", "Solutions Architect", "partner"],
  zoe: ["Zoe Turner", "ramp", "Account Manager", "vendor"],
  isaac: ["Isaac Moreno", "brex", "Relationship Manager", "vendor"],
  julia: ["Julia Brandt", "a16z", "General Partner", "investor"],
  rohan: ["Rohan Iyer", "a16z", "Partner, Infrastructure", "investor"],
  james: ["James Wu", "sequoia", "Partner", "investor"],
  amara: ["Amara Obi", "sequoia", "Associate", "investor"],
  felix: [
    "Felix Weber",
    "cursor",
    "Head of Infrastructure",
    "customer champion",
  ],
  nadia: ["Nadia Rahman", "perplexity", "Finance Lead", "economic buyer"],
  theo: ["Theo Laurent", "huggingface", "Partnerships Lead", "partner"],
  sam: [
    "Sam Whitfield",
    "cloudflare",
    "Product Manager, Workers AI",
    "customer champion",
  ],
  paula: ["Paula Jimenez", "github", "Partner Manager, Marketplace", "partner"],
  rosa: [
    "Rosa Lindqvist",
    "spotify",
    "Staff Engineer (candidate)",
    "candidate",
  ],
  ahmed: [
    "Ahmed Saleh",
    "airbnb",
    "Senior Product Designer (candidate)",
    "candidate",
  ],
  megan: [
    "Megan Price",
    "salesforce",
    "Account Executive (candidate)",
    "candidate",
  ],
} as const satisfies Record<string, Entry>;

export type ContactKey = keyof typeof PEOPLE;

const SLACK_CONNECT = [
  "ana",
  "olive",
  "raj",
  "keiko",
  "nina",
  "marcus",
  "ingrid",
  "ethan",
  "ben",
  "chloe",
  "lena",
  "dev",
  "jonah",
  "mei",
] as const satisfies readonly ContactKey[];

const slackMember = (key: string) => `U0${key.toUpperCase()}`;

const handle = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[^A-Za-z ]/g, "")
    .toLowerCase()
    .split(" ")
    .join(".");

const contact = (key: ContactKey): StoryContact => {
  const [name, employer, title, relationship] = PEOPLE[key];
  const mailbox = relationship === "candidate" ? "gmail" : employer;
  return {
    key,
    name,
    title,
    relationship,
    employer,
    company: mailbox,
    email: `${handle(name)}@${COMPANIES[mailbox].domain}`,
    avatar: avatarOf(key),
    slackId: (SLACK_CONNECT as readonly ContactKey[]).includes(key)
      ? slackMember(key)
      : null,
  };
};

export const external = Object.fromEntries(
  (Object.keys(PEOPLE) as ContactKey[]).map((key) => [key, contact(key)])
) as { readonly [K in ContactKey]: StoryContact };

export const contacts: readonly StoryContact[] = Object.values(external);

export const SENDERS = {
  github: {
    name: "GitHub",
    email: "notifications@github.com",
    logo: COMPANIES.github.logo,
  },
  stripe: {
    name: "Stripe",
    email: "notifications@stripe.com",
    logo: COMPANIES.stripe.logo,
  },
  vercel: {
    name: "Vercel",
    email: "notifications@vercel.com",
    logo: COMPANIES.vercel.logo,
  },
  linear: {
    name: "Linear",
    email: "notifications@linear.app",
    logo: COMPANIES.linear.logo,
  },
  ramp: {
    name: "Ramp",
    email: "no-reply@ramp.com",
    logo: COMPANIES.ramp.logo,
  },
  datadog: {
    name: "Datadog",
    email: "alert@dtdg.co",
    logo: COMPANIES.datadog.logo,
  },
} as const;

export const REPOSITORY = {
  owner: COMPANY.slug,
  name: "billing-api",
  full: `${COMPANY.slug}/billing-api`,
  url: `https://github.com/${COMPANY.slug}/billing-api`,
} as const;

export const PULLS = {
  proration: { number: 482, title: "Proration fix for mid-cycle upgrades" },
  invoiceV3: { number: 491, title: "Invoice layout v3" },
  creditBalance: { number: 494, title: "Credit balance on pilot dashboard" },
  scim: { number: 497, title: "SCIM 2.0 provisioning endpoints" },
  residency: { number: 503, title: "EU data residency for usage events" },
  bulkExport: { number: 505, title: "Async bulk export to S3 and GCS" },
  auditLog: { number: 508, title: "Audit log API" },
} as const;

export type PullKey = keyof typeof PULLS;

export const pullUrl = (number: number) => `${REPOSITORY.url}/pull/${number}`;

type TeamKey = keyof typeof team | "charlie";
type SlackConnectKey = (typeof SLACK_CONNECT)[number];

export const MEMBERS = Object.fromEntries(
  ["charlie", ...Object.keys(team), ...SLACK_CONNECT].map((key) => [
    key,
    slackMember(key),
  ])
) as { readonly [K in TeamKey | SlackConnectKey]: string };

export const CHANNELS = {
  general: "C0GENERAL",
  eng: "C0ENG",
  design: "C0DESIGN",
  product: "C0PRODUCT",
  billing: "C0BILLING",
  customers: "C0CUSTOMERS",
  sales: "C0SALES",
  leadership: "C0LEADERSHIP",
  incidents: "C0INCIDENTS",
  hiring: "C0HIRING",
  random: "C0RANDOM",
  nvidia: "C0NVIDIA",
  shopify: "C0SHOPIFY",
  figma: "C0FIGMA",
  stripe: "C0STRIPE",
  vercel: "C0VERCEL",
  dmMaya: "D0MAYA",
  dmDaniel: "D0DANIEL",
  dmPriya: "D0PRIYA",
  dmSarah: "D0SARAH",
  dmTom: "D0TOM",
  dmAna: "D0ANA",
} as const;

export type ChannelKey = keyof typeof CHANNELS;

export type RequestStatus =
  | "not started"
  | "in progress"
  | "in review"
  | "done";

export interface StoryRequest {
  readonly channel?: ChannelKey;
  readonly customer: CompanyKey;
  readonly dueInDays: number;
  readonly owner: TeamKey;
  readonly prd?: string;
  readonly priority: "high" | "medium" | "low";
  readonly pull?: PullKey;
  readonly requester: ContactKey;
  readonly source: "email" | "slack";
  readonly status: RequestStatus;
  readonly summary: string;
  readonly title: string;
}

export const REQUESTS = {
  nvidiaSso: {
    customer: "nvidia",
    title: "SSO + SCIM",
    summary:
      "Okta SSO with SCIM 2.0 provisioning so 40 teams get billing seats without tickets.",
    requester: "keiko",
    owner: "daniel",
    source: "slack",
    channel: "nvidia",
    status: "in review",
    priority: "high",
    dueInDays: 6,
    prd: "sso-scim",
    pull: "scim",
  },
  nvidiaAudit: {
    customer: "nvidia",
    title: "Audit log API",
    summary:
      "Queryable log of every credit grant, rate change and invoice edit for SOX evidence.",
    requester: "keiko",
    owner: "tom",
    source: "email",
    status: "in progress",
    priority: "high",
    dueInDays: 13,
    prd: "audit-log",
    pull: "auditLog",
  },
  nvidiaCostCentres: {
    customer: "nvidia",
    title: "Committed-spend drawdown by cost centre",
    summary:
      "Split one enterprise commitment across cost centres, each with its own alerts.",
    requester: "olive",
    owner: "sarah",
    source: "email",
    status: "not started",
    priority: "medium",
    dueInDays: 28,
  },
  appleResidency: {
    customer: "apple",
    title: "Data residency",
    summary:
      "Keep usage events and invoices for EU workloads in the EU, with a residency attestation.",
    requester: "nathan",
    owner: "tom",
    source: "email",
    status: "in progress",
    priority: "high",
    dueInDays: 21,
    prd: "data-residency",
    pull: "residency",
  },
  appleSecurity: {
    customer: "apple",
    title: "Supplier security questionnaire",
    summary: "Complete the 212-question supplier security review before legal.",
    requester: "victor",
    owner: "charlie",
    source: "email",
    status: "in review",
    priority: "medium",
    dueInDays: 3,
  },
  shopifyExport: {
    customer: "shopify",
    title: "Bulk export",
    summary:
      "Nightly export of every usage event and invoice line to their warehouse, 400M rows a month.",
    requester: "ingrid",
    owner: "daniel",
    source: "slack",
    channel: "shopify",
    status: "in progress",
    priority: "high",
    dueInDays: 9,
    prd: "bulk-export",
    pull: "bulkExport",
  },
  shopifyGrouping: {
    customer: "shopify",
    title: "Merchant-level invoice grouping",
    summary: "Roll merchant sub-accounts up to one invoice per Plus partner.",
    requester: "nina",
    owner: "priya",
    source: "slack",
    channel: "shopify",
    status: "not started",
    priority: "medium",
    dueInDays: 24,
  },
  shopifyRetries: {
    customer: "shopify",
    title: "Webhook retries with idempotency keys",
    summary:
      "Replay failed invoice webhooks safely during their Black Friday peak.",
    requester: "ethan",
    owner: "daniel",
    source: "email",
    status: "done",
    priority: "high",
    dueInDays: -4,
    pull: "proration",
  },
  figmaCredits: {
    customer: "figma",
    title: "Credit balance on the dashboard",
    summary:
      "Show remaining AI credits with a dollar total for every workspace.",
    requester: "chloe",
    owner: "maya",
    source: "slack",
    channel: "figma",
    status: "in review",
    priority: "medium",
    dueInDays: 2,
    pull: "creditBalance",
  },
  figmaInvoice: {
    customer: "figma",
    title: "Invoice layout v3",
    summary:
      "Group invoice lines by product with usage charts their finance team can read.",
    requester: "ben",
    owner: "priya",
    source: "email",
    status: "in review",
    priority: "medium",
    dueInDays: 1,
    pull: "invoiceV3",
  },
  microsoftMarketplace: {
    customer: "microsoft",
    title: "Azure Marketplace metering",
    summary:
      "Report metered usage to Azure Marketplace so customers can burn down their commitment.",
    requester: "samir",
    owner: "tom",
    source: "email",
    status: "not started",
    priority: "medium",
    dueInDays: 35,
  },
  openaiAlerts: {
    customer: "openai",
    title: "Real-time spend alerts",
    summary:
      "Alert within a minute when a customer crosses 80% of their prepaid credits.",
    requester: "owen",
    owner: "daniel",
    source: "email",
    status: "in progress",
    priority: "high",
    dueInDays: 5,
    prd: "spend-alerts",
  },
  notionHybrid: {
    customer: "notion",
    title: "Hybrid seat + usage pricing",
    summary: "Bill AI add-on seats and overage credits on one invoice.",
    requester: "leo",
    owner: "charlie",
    source: "email",
    status: "in progress",
    priority: "medium",
    dueInDays: 14,
    prd: "hybrid-pricing",
  },
  metaLimits: {
    customer: "meta",
    title: "Per-key rate limits tied to credits",
    summary:
      "Throttle API keys when a team's credits run out instead of failing hard.",
    requester: "tomas",
    owner: "tom",
    source: "email",
    status: "not started",
    priority: "low",
    dueInDays: 42,
  },
  airbnbCurrency: {
    customer: "airbnb",
    title: "Multi-currency invoices",
    summary:
      "Invoice in EUR, GBP and JPY with FX rates locked per billing period.",
    requester: "kenji",
    owner: "sarah",
    source: "email",
    status: "done",
    priority: "medium",
    dueInDays: -10,
  },
} as const satisfies Record<string, StoryRequest>;

export type RequestKey = keyof typeof REQUESTS;

export const REQUEST_LIST = {
  fileId: "F0REQUESTS",
  title: "Customer requests",
  channel: CHANNELS.customers,
} as const;
