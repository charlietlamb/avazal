import type { Page } from "@playwright/test";
import type { MockFixture } from "../src/api/mock/fixture";
import { fillNewTrigger } from "./support/new-trigger";

export interface Board {
  readonly fixture?: MockFixture;
  readonly name: string;
  readonly node: string;
  readonly path: string;
  readonly prepare?: (page: Page) => Promise<void>;
  readonly slug: string;
}

const SOURCE_CHIP = /^Source/;

const LOG_FIXTURE: MockFixture = {
  bulk: false,
  events: [
    "evt_01log1051vercelapiproduction",
    "evt_01log1048slackmayaeng",
    "evt_01log1042githubmerged1184",
    "evt_01log1037githubapproved1184",
    "evt_01log1020linearmoved418",
    "evt_01log1004capystarted418",
    "evt_01log0958githubopened1184",
    "evt_01log0944slackpriyareleases",
    "evt_01log0931vercelwebstaging",
    "evt_01log0920capystarted412",
    "evt_01log1722linearcreated412",
    "evt_01log1658slackdaneng",
    "evt_01log1640linearcreated409",
    "evt_01log1512githubmerged1176",
    "evt_01log1430capyfinished398",
  ],
};

export const BOARDS: readonly Board[] = [
  { slug: "00-sign-in", node: "9G7-0", name: "00 · Sign in", path: "/sign-in" },
  {
    slug: "00a-check-email",
    node: "9GX-0",
    name: "00a · Check your email",
    path: "/sign-in/check-email?email=charlie%40autumn.dev&sentAt=2026-12-03T10%3A54%3A42.000Z",
  },
  {
    slug: "00b-link-expired",
    node: "9JP-0",
    name: "00b · Link expired",
    path: "/sign-in/expired?email=charlie%40autumn.dev",
  },
  {
    slug: "00c-add-passkey",
    node: "9KE-0",
    name: "00c · Add a passkey",
    path: "/passkey",
  },
  {
    slug: "00d-choose-workspace",
    node: "9HM-0",
    name: "00d · Choose workspace",
    path: "/workspaces",
  },
  {
    slug: "00e-create-workspace",
    node: "9IB-0",
    name: "00e · Create workspace",
    path: "/workspaces/new",
    prepare: async (page) => {
      await page.getByLabel("Workspace name").pressSequentially("Autumn");
    },
  },
  {
    slug: "00f-accept-invite",
    node: "9J0-0",
    name: "00f · Accept invite",
    path: "/invite/inv_autumn",
  },
  {
    slug: "01-log",
    node: "36M-0",
    name: "01 · Log",
    path: "/log?open=evt_01log1042githubmerged1184",
    fixture: LOG_FIXTURE,
  },
  {
    slug: "01b-log-filter-menu",
    node: "74X-1",
    name: "01b · Log · filter menu",
    path: "/log?open=evt_01log1042githubmerged1184",
    fixture: LOG_FIXTURE,
    prepare: async (page) => {
      await page.getByRole("button", { name: SOURCE_CHIP }).click();
      await page.getByRole("menuitemcheckbox", { name: "Vercel" }).click();
      await page.getByRole("menuitemcheckbox", { name: "GitHub" }).click();
    },
  },
  {
    slug: "02-chain",
    node: "3T4-0",
    name: "02 · Chain",
    path: "/chains/ENG-412",
  },
  { slug: "02a-chains", node: "6CO-1", name: "02a · Chains", path: "/chains" },
  {
    slug: "03-person",
    node: "449-0",
    name: "03 · Person",
    path: "/people/per_priya5",
  },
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
    path: "/triggers/trg_nudge_reviews",
  },
  {
    slug: "05b-new-trigger",
    node: "6QS-1",
    name: "05b · New trigger",
    path: "/triggers/new",
    prepare: fillNewTrigger,
  },
  { slug: "06-sources", node: "51O-0", name: "06 · Sources", path: "/sources" },
  {
    slug: "06b-sources-grid",
    node: "6VZ-1",
    name: "06b · Sources · grid",
    path: "/sources?view=grid",
  },
  {
    slug: "06c-add-source",
    node: "70G-1",
    name: "06c · Add source",
    path: "/sources?add=true",
    prepare: async (page) => {
      await page.getByRole("dialog").waitFor();
      await page.waitForTimeout(500);
    },
  },
  {
    slug: "07-webhook-source",
    node: "3HZ-0",
    name: "07 · Webhook source",
    path: "/sources/src_support_desk",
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
    fixture: { bulk: false, suggestions: ["sug_dokafor", "sug_sam"] },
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
    path: "/settings/api-keys?create=true",
    prepare: async (page) => {
      await page.getByLabel("Name").pressSequentially("Claude Code");
    },
  },
  {
    slug: "08e-settings-data",
    node: "8L9-1",
    name: "08e · Settings · Data",
    path: "/settings/data",
  },
  {
    slug: "08f-settings-profile",
    node: "9OM-0",
    name: "08f · Settings · Profile",
    path: "/settings/profile",
  },
];
