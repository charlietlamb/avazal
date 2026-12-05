import type { CorpusSplit } from "../../corpus";
import { type Domain, parseTemplates, type Templates } from "./bank";
import { confirmDomainsA } from "./confirm-domains-a";
import { confirmDomainsB } from "./confirm-domains-b";
import { confirmSlack } from "./confirm-slack";
import { confirmWork } from "./confirm-work";
import { devDomains } from "./dev-domains";
import { devSlack } from "./dev-slack";
import { devWork } from "./dev-work";
import { sealedDomainsA } from "./sealed-domains-a";
import { sealedDomainsB } from "./sealed-domains-b";
import { sealedSlack } from "./sealed-slack";
import { sealedWork } from "./sealed-work";
import { testDomainsA } from "./test-domains-a";
import { testDomainsB } from "./test-domains-b";
import { testSlack } from "./test-slack";
import { testWork } from "./test-work";

export interface SplitConfig {
  readonly domains: readonly Domain[];
  readonly names: readonly string[];
  readonly primaries: number;
  readonly start: number;
  readonly stride: number;
  readonly take: number;
  readonly templates: Templates;
}

export type SyntheticSplit = "dev" | "test" | "confirm" | "sealed";

export const splitLabel = (split: SyntheticSplit): CorpusSplit =>
  split === "dev" ? "dev" : "test";

export const ORG_BASE = 300;
export const PEOPLE_PER_ORG = 9;

export const SPLITS: Record<SyntheticSplit, SplitConfig> = {
  dev: {
    domains: devDomains,
    names: ["fernhill-labs", "quillworks", "bramble-hq"],
    primaries: 750,
    start: ORG_BASE,
    stride: 2,
    take: 4,
    templates: parseTemplates(devSlack, devWork),
  },
  test: {
    domains: [...testDomainsA, ...testDomainsB],
    names: [
      "ostrava-systems",
      "tidewater-io",
      "pinecone-works",
      "hollis-vane",
      "saltmarsh-ai",
    ],
    primaries: 1500,
    start: ORG_BASE + 3,
    stride: 3,
    take: 5,
    templates: parseTemplates(testSlack, testWork),
  },
  confirm: {
    domains: [...confirmDomainsA, ...confirmDomainsB],
    names: [
      "marrow-and-vale",
      "kestrel-point",
      "lumen-yard",
      "copperfield-dev",
      "wrenfold-co",
    ],
    primaries: 1500,
    start: ORG_BASE + 20,
    stride: 3,
    take: 5,
    templates: parseTemplates(confirmSlack, confirmWork),
  },
  sealed: {
    domains: [...sealedDomainsA, ...sealedDomainsB],
    names: [
      "harrow-street",
      "aldermoor-io",
      "brightwater-ops",
      "quarry-lane",
      "nettlefield",
    ],
    primaries: 1500,
    start: ORG_BASE + 40,
    stride: 3,
    take: 5,
    templates: parseTemplates(sealedSlack, sealedWork),
  },
};

export const orgNumber = (split: SyntheticSplit, index: number) =>
  SPLITS[split].start + index;
