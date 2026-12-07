import { describe, expect, test } from "bun:test";
import { NEW_GITHUB } from "@avazal/triggers/schema/github-when";
import { EMPTY_PROMPT } from "@/prompt/prompt-dom";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { newValues } from "@/triggers/trigger-draft";

const { api, draftOf } = ledgerTriggers;

const DEPLOYS = {
  _tag: "Github",
  deployments: { _tag: "Only", values: ["production"] },
  repositories: { _tag: "Any" },
  branches: { _tag: "Any" },
  chain: { linearLabels: { _tag: "Only", values: ["acme"] } },
} as const;

describe("ledger triggers backend", () => {
  test("reads triggers and runs from the Ledger API as the shared types", async () => {
    const triggers = await api.list();
    const runs = await api.runs();
    expect(triggers.length).toBeGreaterThan(0);
    expect(
      runs.every(({ triggerId }) => triggers.some(({ id }) => id === triggerId))
    ).toBe(true);
  });

  test("keeps deployments and chain labels through a save", async () => {
    const draft = draftOf({
      ...newValues("personal"),
      name: "Acme deploys",
      prompt: { ...EMPTY_PROMPT, text: "Tell me." },
      when: { sources: [DEPLOYS], fitsPrompt: false },
    });
    expect(draft).not.toBeNull();
    if (draft === null) {
      return;
    }
    const created = await api.create(draft);
    expect(created.when.sources).toEqual([DEPLOYS]);
    expect((await api.toggle(created.id, false)).enabled).toBe(false);
    await api.remove(created.id);
    expect((await api.list()).some(({ id }) => id === created.id)).toBe(false);
  });

  test("a Ledger trigger needs a GitHub event", () => {
    const values = { ...newValues("personal"), name: "No event" };
    expect(
      draftOf({ ...values, prompt: { ...EMPTY_PROMPT, text: "Tell me." } })
    ).toBeNull();
    expect(
      draftOf({
        ...values,
        prompt: { ...EMPTY_PROMPT, text: "Tell me." },
        when: { sources: [NEW_GITHUB], fitsPrompt: false },
      })
    ).not.toBeNull();
  });

  test("retries a run that wasn't sent", async () => {
    const failed = (await api.runs()).find(({ state }) => state === "failed");
    expect(failed).toBeDefined();
    if (failed === undefined) {
      return;
    }
    const { runId } = await api.retry(failed.id);
    expect(runId).toBe(failed.id);
    expect((await api.runs()).find(({ id }) => id === runId)?.state).not.toBe(
      "failed"
    );
  });
});
