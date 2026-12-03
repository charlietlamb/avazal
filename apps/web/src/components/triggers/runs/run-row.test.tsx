import { expect, test } from "bun:test";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { renderToStaticMarkup } from "react-dom/server";
import { RunRow } from "@/components/triggers/runs/run-row";
import { skipEntry } from "@/triggers/trigger-runs";

test("a skipped run remains selectable, with the explanation reserved for details", () => {
  const at = new Date("2026-12-02T09:26:00Z");
  const entry = skipEntry({
    at,
    fired: { _tag: "Due", slot: at },
    id: "tskip_a",
    reason: "hourly_limit",
    triggerId: TriggerId.make("trg_a"),
    wouldFireAt: null,
  });
  const html = renderToStaticMarkup(
    <RunRow
      entry={entry}
      name="Release digest"
      onSelect={() => undefined}
      selected
      source="Schedule"
    />
  );

  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain("Skipped");
  expect(html).toContain("Release digest · Schedule");
  expect(html).not.toContain(entry.result);
});
