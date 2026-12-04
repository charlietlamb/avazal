import { slackTeam } from "../fixture-people";

export const HOT_ORG = 0;
export const ORG_COUNT = 10;
export const AREAS = 3;

const owners = [
  "northwind",
  "tessera",
  "kestrel",
  "marlow",
  "orchard",
  "pylon",
  "quarry",
  "ridgeway",
  "saltmarsh",
  "tidewater",
] as const;
const areaWords = [
  [
    "billing",
    "payments",
    "revenue",
    "finance",
    "invoicing",
    "checkout",
    "pricing",
    "plans",
    "ledger",
    "payouts",
  ],
  [
    "platform",
    "core",
    "infra",
    "backend",
    "services",
    "runtime",
    "data",
    "edge",
    "systems",
    "reliability",
  ],
  [
    "web",
    "app",
    "growth",
    "frontend",
    "storefront",
    "site",
    "design",
    "client",
    "mobile",
    "dashboard",
  ],
] as const;
const teamKeys = [
  ["BIL", "PAY", "REV", "FIN", "INV", "CHK", "PRC", "PLN", "LDG", "POUT"],
  ["PLAT", "CORE", "INFRA", "BACK", "SVC", "RUN", "DATA", "EDGE", "SYS", "REL"],
  ["WEB", "APP", "GRO", "FE", "STORE", "SITE", "UX", "CLI", "MOB", "DASH"],
] as const;
const repoSuffixes = ["api", "core", "app"] as const;

export interface Channel {
  readonly id: string;
  readonly name: string;
}

export interface World {
  readonly areas: readonly string[];
  readonly channels: readonly Channel[];
  readonly domain: string;
  readonly org: number;
  readonly owner: string;
  readonly repos: readonly string[];
  readonly slackTeam: string;
  readonly teams: readonly string[];
}

export const worldOf = (org: number): World => {
  const owner = owners[org] as string;
  const areas = areaWords.map((words) => words[org] as string);
  const repoCount = org % 2 === 0 ? AREAS : AREAS - 1;
  return {
    org,
    owner,
    domain: `${owner}.io`,
    slackTeam: slackTeam(org),
    areas,
    teams: teamKeys.map((keys) => keys[org] as string),
    repos: areas
      .slice(0, repoCount)
      .map((word, index) => `${owner}/${word}-${repoSuffixes[index]}`),
    channels: [...areas, "engineering"].map((name, index) => ({
      name,
      id: `C0${(org * 10 + index + 40_000).toString(36).toUpperCase()}7K2`,
    })),
  };
};

export const repoOf = (world: World, area: number) =>
  world.repos[Math.min(area, world.repos.length - 1)] as string;

export const otherRepo = (world: World, repo: string) =>
  world.repos[(world.repos.indexOf(repo) + 1) % world.repos.length] as string;
