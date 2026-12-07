import { describe, expect, test } from "bun:test";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ledgerTriggers } from "@/triggers/ledger-triggers";

const { api } = ledgerTriggers;

const CHANGELOG = TriggerId.make("trg_ledger_changelog");

describe("ledger trigger sample backend", () => {
  test("serves sample triggers and runs as the shared trigger types", async () => {
    const triggers = await api.list();
    const runs = await api.runs();
    expect(triggers.map(({ name }) => name)).toContain("Changelog on merge");
    expect(
      runs.every(({ triggerId }) => triggers.some(({ id }) => id === triggerId))
    ).toBe(true);
  });

  test("a manual run shows up first in the runs list", async () => {
    const { runId } = await api.runNow(CHANGELOG);
    const [latest] = await api.runs();
    expect(latest?.id).toBe(runId);
    expect(latest?.cause).toBe("manual");
    expect(latest?.triggerId).toBe(CHANGELOG);
  });

  test("creates, toggles and removes a trigger", async () => {
    const created = await api.create({
      name: "Deploy failure triage",
      scope: "personal",
      when: {
        sources: [
          { _tag: "Schedule", days: ["monday"], at: "09:00", reads: [] },
        ],
        fitsPrompt: false,
      },
      agent: { _tag: "Avazal" },
      prompt: "Summarise failed deploys.",
    });
    expect((await api.toggle(created.id, false)).enabled).toBe(false);
    await api.remove(created.id);
    expect((await api.list()).some(({ id }) => id === created.id)).toBe(false);
  });

  test("describes a prompt as a draft the composer can save", async () => {
    const reply = await api.describe({ text: "Tell me when Acme's fix ships" });
    expect(reply._tag).toBe("Drafted");
  });
});
