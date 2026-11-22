export type Relationship =
  | "customer champion"
  | "buyer"
  | "investor"
  | "partner"
  | "candidate"
  | "vendor";

export interface StoryCompany {
  readonly domain: string;
  readonly logo: string;
  readonly name: string;
}

export interface StoryPerson {
  readonly avatar: string;
  readonly company: string;
  readonly email: string;
  readonly name: string;
  readonly title: string;
}

export interface ExternalPerson extends StoryPerson {
  readonly relationship: Relationship;
}

const ASSETS = "/dev/story";

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replaceAll("'", "")
    .replaceAll(/[^a-z0-9]+/g, "-");

const avatarOf = (name: string) => `${ASSETS}/people/${slugOf(name)}.webp`;

const company = (name: string, domain: string): StoryCompany => ({
  name,
  domain,
  logo: `${ASSETS}/logos/${domain.split(".")[0]}.webp`,
});

export const COMPANY = {
  ...company("Brindle", "brindle.test"),
  logo: "/dev/logos/brindle.svg",
  slug: "brindle",
  pitch: "billing infrastructure for AI startups",
  site: "https://brindle.test",
  docs: "https://docs.brindle.test",
} as const;

export const BILLING_APP = `${COMPANY.name} Billing`;

export const charlie: StoryPerson = {
  name: "Charlie Lamb",
  email: "charlie@avazal.test",
  title: "CEO",
  company: COMPANY.name,
  avatar: avatarOf("Charlie Lamb"),
};

const staff = (name: string, title: string): StoryPerson => ({
  name,
  email: `${name.split(" ")[0]?.toLowerCase()}@${COMPANY.domain}`,
  title,
  company: COMPANY.name,
  avatar: avatarOf(name),
});

export const team = {
  maya: staff("Maya Chen", "Design lead"),
  daniel: staff("Daniel Ortiz", "Engineer"),
  priya: staff("Priya Raman", "Product designer"),
  sarah: staff("Sarah Kim", "Customer success"),
  tom: staff("Tom Becker", "Engineering manager"),
} as const;

export const COMPANIES = {
  nvidia: company("NVIDIA", "nvidia.com"),
  apple: company("Apple", "apple.com"),
  shopify: company("Shopify", "shopify.com"),
  openai: company("OpenAI", "openai.com"),
  figma: company("Figma", "figma.com"),
  notion: company("Notion", "notion.so"),
  datadog: company("Datadog", "datadoghq.com"),
  snowflake: company("Snowflake", "snowflake.com"),
  airbnb: company("Airbnb", "airbnb.com"),
  spotify: company("Spotify", "spotify.com"),
  uber: company("Uber", "uber.com"),
  atlassian: company("Atlassian", "atlassian.com"),
  adobe: company("Adobe", "adobe.com"),
  netflix: company("Netflix", "netflix.com"),
  google: company("Google", "google.com"),
  meta: company("Meta", "meta.com"),
  microsoft: company("Microsoft", "microsoft.com"),
  amazon: company("Amazon Web Services", "amazon.com"),
  stripe: company("Stripe", "stripe.com"),
  vercel: company("Vercel", "vercel.com"),
  linear: company("Linear", "linear.app"),
  salesforce: company("Salesforce", "salesforce.com"),
  sequoia: company("Sequoia Capital", "sequoiacap.com"),
  a16z: company("Andreessen Horowitz", "a16z.com"),
  ramp: company("Ramp", "ramp.com"),
  brex: company("Brex", "brex.com"),
} as const;

type CompanyKey = keyof typeof COMPANIES;

const at = (
  name: string,
  key: CompanyKey,
  title: string,
  relationship: Relationship
): ExternalPerson => {
  const { domain, name: companyName } = COMPANIES[key];
  return {
    name,
    email: `${slugOf(name).replace("-", ".")}@${domain}`,
    title,
    company: companyName,
    relationship,
    avatar: avatarOf(name),
  };
};

export const external = {
  ana: at(
    "Ana Ruiz",
    "nvidia",
    "Director, Platform Engineering",
    "customer champion"
  ),
  olive: at("Olive Grant", "nvidia", "Finance Director", "buyer"),
  kenji: at(
    "Kenji Watanabe",
    "nvidia",
    "Staff Engineer, Identity",
    "customer champion"
  ),
  marcus: at("Marcus Bell", "nvidia", "IT Security Lead", "buyer"),
  leah: at("Leah Goldberg", "nvidia", "Procurement Manager", "buyer"),
  ben: at(
    "Ben Carter",
    "apple",
    "Engineering Manager, Services Billing",
    "customer champion"
  ),
  claire: at(
    "Claire Dubois",
    "apple",
    "Privacy and Compliance Counsel",
    "buyer"
  ),
  ravi: at(
    "Ravi Menon",
    "apple",
    "Senior Program Manager",
    "customer champion"
  ),
  hannah: at("Hannah Lee", "apple", "Procurement Lead", "buyer"),
  nina: at(
    "Nina Alvarez",
    "shopify",
    "Head of Merchant Billing",
    "customer champion"
  ),
  owen: at("Owen Fraser", "shopify", "Data Platform Lead", "customer champion"),
  zoe: at("Zoe Martin", "shopify", "Finance Systems Manager", "buyer"),
  tariq: at("Tariq Haddad", "shopify", "Senior Developer", "customer champion"),
  elena: at(
    "Elena Petrova",
    "openai",
    "Billing Platform Lead",
    "customer champion"
  ),
  sam: at("Sam Okafor", "openai", "Head of Revenue Operations", "buyer"),
  mia: at(
    "Mia Thompson",
    "figma",
    "Product Manager, Billing",
    "customer champion"
  ),
  lucas: at("Lucas Moreau", "figma", "Finance Manager", "buyer"),
  grace: at("Grace Liu", "notion", "Growth Engineer", "customer champion"),
  ethan: at("Ethan Brooks", "notion", "Revenue Operations Manager", "buyer"),
  sofia: at(
    "Sofia Rossi",
    "datadog",
    "Engineering Manager",
    "customer champion"
  ),
  jack: at("Jack Nolan", "datadog", "Procurement Specialist", "buyer"),
  chloe: at(
    "Chloe Bennett",
    "airbnb",
    "Payments Engineering Lead",
    "customer champion"
  ),
  diego: at("Diego Santos", "airbnb", "Head of Finance Systems", "buyer"),
  freya: at(
    "Freya Nilsson",
    "spotify",
    "Engineering Manager, Payments",
    "customer champion"
  ),
  arjun: at(
    "Arjun Patel",
    "uber",
    "Senior Product Manager, Payments",
    "customer champion"
  ),
  liam: at(
    "Liam O'Connor",
    "atlassian",
    "Principal Platform Engineer",
    "customer champion"
  ),
  amara: at("Amara Nwosu", "atlassian", "Finance Lead", "buyer"),
  victor: at(
    "Victor Hale",
    "adobe",
    "Director, Commerce Engineering",
    "customer champion"
  ),
  lena: at("Lena Fischer", "stripe", "Partner Manager", "partner"),
  henrik: at("Henrik Larsen", "stripe", "Solutions Architect", "partner"),
  isabel: at(
    "Isabel Cruz",
    "snowflake",
    "Partner Solutions Architect",
    "partner"
  ),
  felix: at("Felix Wagner", "snowflake", "Alliances Manager", "partner"),
  noor: at("Noor Khalil", "linear", "Customer Success", "partner"),
  adam: at("Adam Kowalski", "linear", "Partnerships Lead", "partner"),
  james: at("James Wu", "sequoia", "Partner", "investor"),
  megan: at("Megan Shaw", "sequoia", "Principal", "investor"),
  david: at("David Levin", "a16z", "General Partner", "investor"),
  tessa: at("Tessa Ward", "a16z", "Partner", "investor"),
  rachel: at(
    "Rachel Adams",
    "salesforce",
    "AppExchange Partner Manager",
    "partner"
  ),
  rosa: at(
    "Rosa Lindqvist",
    "spotify",
    "Senior Software Engineer",
    "candidate"
  ),
  kai: at("Kai Nakamura", "google", "Staff Software Engineer", "candidate"),
  julia: at("Julia Weiss", "netflix", "Engineering Manager", "candidate"),
  omar: at("Omar Farouk", "meta", "Product Designer", "candidate"),
  danielle: at(
    "Danielle Wright",
    "microsoft",
    "Senior Site Reliability Engineer",
    "candidate"
  ),
  parker: at("James Park", "vercel", "Solutions Engineer", "vendor"),
  ines: at("Ines Carvalho", "vercel", "Account Executive", "vendor"),
  nick: at("Nick Rhodes", "ramp", "Account Manager", "vendor"),
  laura: at("Laura Fenwick", "brex", "Customer Success Manager", "vendor"),
  paul: at("Paul Novak", "amazon", "Startup Account Manager", "vendor"),
  erin: at("Erin Walsh", "google", "Customer Engineer, Google Cloud", "vendor"),
  greg: at("Greg Hollis", "microsoft", "Startups Partner Lead", "vendor"),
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
} as const;

export const pullUrl = (number: number) => `${REPOSITORY.url}/pull/${number}`;

export const MEMBERS = {
  charlie: "U0CHARLIE",
  maya: "U0MAYA",
  daniel: "U0DANIEL",
  priya: "U0PRIYA",
  sarah: "U0SARAH",
  tom: "U0TOM",
  ana: "U0ANA",
  kenji: "U0KENJI",
  marcus: "U0MARCUS",
  ben: "U0BEN",
  ravi: "U0RAVI",
  nina: "U0NINA",
  owen: "U0OWEN",
  tariq: "U0TARIQ",
  lena: "U0LENA",
  parker: "U0JAMES",
  noor: "U0NOOR",
} as const;

export const CHANNELS = {
  general: "C0GENERAL",
  design: "C0DESIGN",
  eng: "C0ENG",
  billing: "C0BILLING",
  customers: "C0CUSTOMERS",
  leadership: "C0LEADERSHIP",
  nvidia: "C0NVIDIA",
  apple: "C0APPLE",
  shopify: "C0SHOPIFY",
  dmMaya: "D0MAYA",
  dmSarah: "D0SARAH",
} as const;
