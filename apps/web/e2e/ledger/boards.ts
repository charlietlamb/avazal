import type { Page } from "@playwright/test";
import type { MockFixture } from "@/ledger/api/mock/fixture";
import { fillNewTrigger } from "./support/new-trigger";

export interface Board {
  readonly fixture?: MockFixture;
  readonly name: string;
  readonly node: string;
  readonly path: string;
  readonly prepare?: (page: Page) => Promise<void>;
  readonly slug: string;
}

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
  {
    slug: "01c-log-event-pane",
    node: "AGM-2",
    name: "01c · Log · event pane",
    path: "/?open=evt_01log1042githubmerged1184",
    fixture: LOG_FIXTURE,
  },
  {
    slug: "01e-log-filter",
    node: "AYC-2",
    name: "01e · Log · filter",
    path: "/",
    fixture: LOG_FIXTURE,
    prepare: async (page) => {
      await page.getByRole("button", { name: "Filter", exact: true }).click();
      await page.getByRole("menuitem", { name: "Person" }).click();
      await page.getByPlaceholder("Filter people").waitFor();
    },
  },
  {
    slug: "02-chain",
    node: "3T4-0",
    name: "02 · Chain",
    path: "/chains/ENG-412",
  },
  {
    slug: "02h-chain-waiting",
    node: "TV1-1",
    name: "02h · Chain · Waiting",
    path: "/chains/ENG-412",
    fixture: { bulk: false, waiting: true },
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
  {
    slug: "13-inbox",
    node: "T3K-1",
    name: "15 · Inbox · Reply",
    path: "/inbox?open=ask_01acmewebhookretriescharli",
  },
];
