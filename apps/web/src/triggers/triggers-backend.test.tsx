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
  return <span>{`${key} ${paths.list}`}</span>;
}

describe("triggers backend seam", () => {
  test("the Workspace backend is the default", () => {
    expect(renderToStaticMarkup(<ShownBackend />)).toContain(
      "workspace /w/settings/triggers"
    );
  });

  test("the Ledger mount swaps in its own backend and paths", () => {
    expect(
      renderToStaticMarkup(
        <TriggersBackendContext value={ledgerTriggers}>
          <ShownBackend />
        </TriggersBackendContext>
      )
    ).toContain("ledger /triggers");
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
