import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import {
  TriggersBackendContext,
  useTriggersBackend,
} from "@/triggers/triggers-backend";
import { triggerRunsQuery, triggersQuery } from "@/triggers/triggers-queries";
import { workspaceTriggers } from "@/triggers/workspace-triggers";

function ShownBackend() {
  const { key, paths } = useTriggersBackend();
  return <span>{`${key} ${paths.list} ${paths.trigger}`}</span>;
}

describe("triggers backend seam", () => {
  test("trigger screens need a backend", () => {
    expect(() => renderToStaticMarkup(<ShownBackend />)).toThrow(
      "TriggersBackendContext"
    );
  });

  test("each mount provides its own backend and paths", () => {
    expect(
      renderToStaticMarkup(
        <TriggersBackendContext value={workspaceTriggers}>
          <ShownBackend />
        </TriggersBackendContext>
      )
    ).toContain(
      "workspace /w/settings/triggers /w/settings/triggers/$triggerId"
    );
    expect(
      renderToStaticMarkup(
        <TriggersBackendContext value={ledgerTriggers}>
          <ShownBackend />
        </TriggersBackendContext>
      )
    ).toContain("ledger /triggers /triggers/$triggerId");
  });

  test("each backend offers only the GitHub events it can save", () => {
    const ledger = ledgerTriggers.githubEvents;
    const workspace = workspaceTriggers.githubEvents;
    expect(ledger.deployments).toEqual(["production", "preview"]);
    expect([...ledger.pullRequests, ...ledger.issues]).toEqual([]);
    expect(ledger.conditions.has("chain")).toBe(true);
    expect(workspace.deployments).toEqual([]);
    expect(workspace.pullRequests.length).toBeGreaterThan(0);
    expect(workspace.issues.length).toBeGreaterThan(0);
    expect(workspace.conditions.has("chain")).toBe(false);
  });

  test("Ledger triggers mention channels but have no agent, places or Run now", () => {
    expect(ledgerTriggers.features.has("agents")).toBe(false);
    expect(ledgerTriggers.features.has("slack")).toBe(false);
    expect(ledgerTriggers.features.has("mentions")).toBe(true);
    expect(ledgerTriggers.copy.noRuns).not.toContain("Run it now");
    expect(workspaceTriggers.features.has("agents")).toBe(true);
    expect(workspaceTriggers.features.has("mentions")).toBe(true);
  });

  test("each backend caches its triggers and runs apart", () => {
    expect(triggersQuery(ledgerTriggers).queryKey).not.toEqual(
      triggersQuery(workspaceTriggers).queryKey
    );
    expect(triggerRunsQuery(ledgerTriggers).queryKey).not.toEqual(
      triggerRunsQuery(workspaceTriggers).queryKey
    );
  });
});
