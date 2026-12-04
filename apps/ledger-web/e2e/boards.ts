import type { Page } from "@playwright/test";
import type { MockFixture } from "../src/api/mock/fixture";

export interface Board {
  readonly fixture?: MockFixture;
  readonly name: string;
  readonly node: string;
  readonly path: string;
  readonly prepare?: (page: Page) => Promise<void>;
  readonly slug: string;
}

export const BOARDS: readonly Board[] = [
  { slug: "01-log", node: "36M-0", name: "01 · Log", path: "/log" },
  {
    slug: "01b-log-filter-menu",
    node: "74X-1",
    name: "01b · Log · filter menu",
    path: "/log",
  },
  { slug: "02-chain", node: "3T4-0", name: "02 · Chain", path: "/chains" },
  { slug: "02a-chains", node: "6CO-1", name: "02a · Chains", path: "/chains" },
  { slug: "03-person", node: "449-0", name: "03 · Person", path: "/people" },
  { slug: "03a-people", node: "6JK-1", name: "03a · People", path: "/people" },
  {
    slug: "04-triggers",
    node: "4FE-0",
    name: "04 · Triggers",
    path: "/triggers",
  },
  {
    slug: "05-trigger",
    node: "4QJ-0",
    name: "05 · Trigger",
    path: "/triggers",
  },
  {
    slug: "05b-new-trigger",
    node: "6QS-1",
    name: "05b · New trigger",
    path: "/triggers",
  },
  { slug: "06-sources", node: "51O-0", name: "06 · Sources", path: "/sources" },
  {
    slug: "06b-sources-grid",
    node: "6VZ-1",
    name: "06b · Sources · grid",
    path: "/sources",
  },
  {
    slug: "06c-add-source",
    node: "70G-1",
    name: "06c · Add source",
    path: "/sources",
  },
  {
    slug: "07-webhook-source",
    node: "3HZ-0",
    name: "07 · Webhook source",
    path: "/sources",
  },
  {
    slug: "08-settings-general",
    node: "7G9-1",
    name: "08 · Settings · General",
    path: "/settings/general",
  },
  {
    slug: "08a-settings-members",
    node: "8NQ-1",
    name: "08a · Settings · Members",
    path: "/settings/members",
  },
  {
    slug: "08b-settings-people",
    node: "8Q7-1",
    name: "08b · Settings · People",
    path: "/settings/people",
  },
  {
    slug: "08c-settings-api-keys",
    node: "8SO-1",
    name: "08c · Settings · API keys",
    path: "/settings/api-keys",
  },
  {
    slug: "08d-settings-new-key",
    node: "8V5-1",
    name: "08d · Settings · New key",
    path: "/settings/api-keys",
  },
  {
    slug: "08e-settings-data",
    node: "8L9-1",
    name: "08e · Settings · Data",
    path: "/settings/data",
  },
];
