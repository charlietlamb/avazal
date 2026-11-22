export interface StoryPerson {
  readonly email: string;
  readonly name: string;
}

const at = (name: string, email: string): StoryPerson => ({ name, email });

export const COMPANY = {
  name: "Brindle",
  slug: "brindle",
  domain: "brindle.test",
  pitch: "billing infrastructure for AI startups",
  site: "https://brindle.test",
  docs: "https://docs.brindle.test",
} as const;

export const BILLING_APP = `${COMPANY.name} Billing`;

export const charlie = at("Charlie Lamb", "charlie@avazal.test");

const staff = (name: string) =>
  at(name, `${name.split(" ")[0]?.toLowerCase()}@${COMPANY.domain}`);

export const team = {
  maya: staff("Maya Chen"),
  daniel: staff("Daniel Ortiz"),
  priya: staff("Priya Raman"),
  sarah: staff("Sarah Kim"),
  tom: staff("Tom Becker"),
} as const;

export const BRANDS = {
  northwind: { name: "Northwind", domain: "northwind.test" },
  harbor: { name: "Harbor", domain: "harbor.test" },
  acme: { name: "Acme", domain: "acme.test" },
  cedar: { name: "Cedar Ventures", domain: "cedarventures.test" },
  paylark: { name: "Paylark", domain: "paylark.test" },
  skyhook: { name: "Skyhook", domain: "skyhook.test" },
  trackwell: { name: "Trackwell", domain: "trackwell.test" },
  brightcard: { name: "Brightcard", domain: "brightcard.test" },
  hookline: { name: "Hookline", domain: "hookline.test" },
} as const;

export const external = {
  ana: at("Ana Ruiz", `ana@${BRANDS.northwind.domain}`),
  olive: at("Olive Grant", `olive@${BRANDS.northwind.domain}`),
  james: at("James Wu", `james@${BRANDS.cedar.domain}`),
  nina: at("Nina Alvarez", `nina@${BRANDS.harbor.domain}`),
  ben: at("Ben Carter", `ben@${BRANDS.acme.domain}`),
  lena: at("Lena Fischer", `lena@${BRANDS.paylark.domain}`),
  rosa: at("Rosa Lindqvist", "rosa@lindqvist.test"),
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
} as const;

export const CHANNELS = {
  general: "C0GENERAL",
  design: "C0DESIGN",
  eng: "C0ENG",
  billing: "C0BILLING",
  customers: "C0CUSTOMERS",
  leadership: "C0LEADERSHIP",
  northwind: "C0NORTHWIND",
  dmMaya: "D0MAYA",
  dmSarah: "D0SARAH",
} as const;
