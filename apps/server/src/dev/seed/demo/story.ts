import { TEST_OWNER } from "../people";
import { person } from "../seed-case";

export const COMPANY = {
  name: "Autumn",
  domain: "useautumn.com",
  pitch: "billing infrastructure for AI startups",
} as const;

export const charlie = TEST_OWNER;

export const team = {
  maya: person("Maya Chen", "maya@useautumn.com"),
  daniel: person("Daniel Ortiz", "daniel@useautumn.com"),
  priya: person("Priya Raman", "priya@useautumn.com"),
  sarah: person("Sarah Kim", "sarah@useautumn.com"),
  tom: person("Tom Becker", "tom@useautumn.com"),
} as const;

export const external = {
  ana: person("Ana Ruiz", "ana@northwind.vc"),
  olive: person("Olive Grant", "olive@northwind.vc"),
  james: person("James Wu", "james@cedarventures.com"),
  nina: person("Nina Alvarez", "nina@harbor.io"),
  ben: person("Ben Carter", "ben@acme.dev"),
  lena: person("Lena Fischer", "lena@stripe.com"),
  rosa: person("Rosa Lindqvist", "rosa.lindqvist@hey.com"),
} as const;

export const TITLES: Readonly<Record<string, { company: string; title: string }>> =
  {
    [team.maya.email]: { company: COMPANY.name, title: "Design lead" },
    [team.daniel.email]: { company: COMPANY.name, title: "Engineer" },
    [team.priya.email]: { company: COMPANY.name, title: "Product designer" },
    [team.sarah.email]: { company: COMPANY.name, title: "Customer success" },
    [team.tom.email]: { company: COMPANY.name, title: "Engineering manager" },
    [external.ana.email]: { company: "Northwind", title: "Partner" },
    [external.olive.email]: { company: "Northwind", title: "Head of finance" },
    [external.james.email]: { company: "Cedar Ventures", title: "General partner" },
    [external.nina.email]: { company: "Harbor", title: "VP Operations" },
    [external.ben.email]: { company: "Acme", title: "Head of platform" },
    [external.lena.email]: { company: "Stripe", title: "Partner manager" },
    [external.rosa.email]: { company: "Candidate", title: "Staff engineer" },
  };

export const REPOSITORY = {
  owner: "autumn",
  name: "billing-api",
  full: "autumn/billing-api",
  url: "https://github.com/autumn/billing-api",
} as const;

export const PULLS = {
  proration: { number: 482, title: "Proration fix for mid-cycle upgrades" },
  invoiceV3: { number: 491, title: "Invoice layout v3" },
  creditBalance: { number: 494, title: "Credit balance on pilot dashboard" },
} as const;

export const pullUrl = (number: number) => `${REPOSITORY.url}/pull/${number}`;
