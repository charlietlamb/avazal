import { describe, expect, test } from "bun:test";
import { ANY, picked } from "@avazal/triggers/schema/selection";
import { LEDGER_GITHUB } from "@/triggers/ledger-github-events";
import { toggleFamily } from "@/triggers/when-values";
import {
  catalogSelection,
  conditionsForLedgerEvents,
  ledgerWhenCatalog,
} from "./ledger-when-catalog";

const legacyDeploy = {
  family: "deployments",
  value: "production",
  pick: "deployments.production",
  label: "Deployed to production",
  types: ["github.deployment.success"],
  conditions: ["repositories", "branches", "chain"],
  ready: true,
} as const;

const deploy = { ...legacyDeploy, provider: "github" } as const;

const slack = {
  family: "messages",
  value: "reply",
  pick: "messages.reply",
  label: "Message replied to",
  types: ["slack.message"],
  conditions: ["where", "bots"],
  provider: "slack",
  ready: true,
} as const;

describe("Ledger When catalog", () => {
  test("uses existing GitHub choices without semantic drafts on the old wire response", () => {
    expect(ledgerWhenCatalog({ items: [legacyDeploy] })).toEqual({
      source: "legacy",
      semanticReady: false,
    });
  });

  test("uses existing GitHub choices while the catalog is unavailable", () => {
    expect(ledgerWhenCatalog(undefined)).toEqual({
      source: "legacy",
      semanticReady: false,
    });
  });

  test("does not add pull requests to the web-first fallback", () => {
    expect(LEDGER_GITHUB.deployments).toEqual(["production", "preview"]);
    expect(LEDGER_GITHUB.pullRequests).toEqual([]);

    const pullRequest = {
      ...deploy,
      family: "pullRequests",
      pick: "pullRequests.merged",
      value: "merged",
      label: "Pull request merged",
      types: ["github.pull_request.merged"],
    };
    const catalog = ledgerWhenCatalog({
      items: [deploy, pullRequest],
    });
    expect(catalog).toMatchObject({
      source: "catalog",
      github: [deploy, pullRequest],
    });
  });

  test("uses the new catalog labels but excludes Slack until its entries are ready", () => {
    const github = { ...deploy, label: "Label from the API" };
    expect(
      ledgerWhenCatalog({ items: [github, { ...slack, ready: false }] })
    ).toEqual({
      source: "catalog",
      github: [github],
      slack: [],
      semanticReady: false,
    });
  });

  test("exposes Gmail only when the catalogue supplies a ready mailbox", () => {
    const gmailMailbox = { id: "mailbox-1", email: "viewer@example.test" };
    expect(ledgerWhenCatalog({ items: [deploy], gmailMailbox })).toMatchObject({
      source: "catalog",
      gmailMailbox,
    });
    expect(ledgerWhenCatalog({ items: [deploy] })).not.toHaveProperty(
      "gmailMailbox"
    );
  });

  test("enables ready Slack picks independently of semantic execution", () => {
    const catalog = { items: [deploy, slack] };
    expect(ledgerWhenCatalog(catalog)).toEqual({
      source: "catalog",
      github: [deploy],
      slack: [slack],
      semanticReady: false,
    });
    expect(
      ledgerWhenCatalog({ ...catalog, semanticConditions: true }).semanticReady
    ).toBe(true);
  });

  test("shows saved Any as selected catalog events and deselects the clicked event", () => {
    const events = ["production", "preview"] as const;
    const selection = catalogSelection(ANY, events);
    expect(picked(selection ?? ANY)).toEqual(events);
    const remaining = toggleFamily(selection, "production");
    expect(remaining).toEqual({ _tag: "Only", values: ["preview"] });
    expect(toggleFamily(remaining, "preview")).toBeUndefined();
    expect(catalogSelection(undefined, events)).toBeUndefined();
  });

  test("offers only filters supported by all selected events", () => {
    const pr = { pick: "pullRequests.merged", conditions: ["repositories"] };
    const available = [deploy, pr];
    expect(
      conditionsForLedgerEvents(available, [deploy.pick, pr.pick])
    ).toEqual(["repositories"]);
    expect(conditionsForLedgerEvents(available, [])).toEqual([]);
    expect(
      conditionsForLedgerEvents(available, [deploy.pick, slack.pick])
    ).toEqual([]);
  });
});
