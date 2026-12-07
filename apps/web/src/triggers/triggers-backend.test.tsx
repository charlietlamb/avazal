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

  test("only the Ledger offers deploys and chain labels", () => {
    expect(ledgerTriggers.features.has("chain")).toBe(true);
    expect(workspaceTriggers.features.has("chain")).toBe(false);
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
