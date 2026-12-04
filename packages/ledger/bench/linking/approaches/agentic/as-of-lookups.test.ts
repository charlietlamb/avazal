import { expect, test } from "bun:test";
import type { LinkInput } from "../../../../src/links/link-input";
import { asOfLookups } from "./as-of-lookups";

const makeEvent = (
  seq: number,
  subject: string,
  fields: Partial<LinkInput> = {}
): LinkInput => ({
  id: `evt_${String(seq).padStart(26, "0")}`,
  seq,
  organizationId: "org",
  type: "slack.message.posted",
  subject,
  actor: "slack:U123",
  occurredAt: new Date(2026, 0, 1, 0, seq).toISOString(),
  title: "Dispatch",
  text: "Correct the dispatch window",
  ...fields,
});

test("every read is bounded to earlier same-org evidence", () => {
  const root = "slack:C123/123";
  const pull = "github:org/repo/pull/4";
  const deploy = "github:org/repo/deployments/5";
  const focal = makeEvent(5, "slack:C123/456", {
    data: { ts: "456", threadTs: "123" },
  });
  const previous = makeEvent(1, root);
  const change = makeEvent(2, pull, {
    data: { files: [{ filename: "dispatch.ts", patch: "+ use cutoff" }] },
  });
  const shipment = makeEvent(3, deploy, {
    data: {
      manifest: [pull],
      unrelated: "never expose arbitrary event fields",
    },
  });
  const events = [
    previous,
    change,
    shipment,
    makeEvent(4, pull, { organizationId: "other-org" }),
    makeEvent(6, pull),
    makeEvent(7, root, { occurredAt: focal.occurredAt }),
  ];
  const lookups = asOfLookups(
    { focal, events },
    new Set([pull]),
    () => new Set([root])
  );
  const read = (key: string) => lookups[key]?.read();
  expect(read("thread")?.map(({ id }) => id)).toEqual([previous.id]);
  expect(read("neighbours")?.map(({ id }) => id)).toEqual([previous.id]);
  expect(read("search")?.map(({ id }) => id)).toEqual([
    shipment.id,
    change.id,
    previous.id,
  ]);
  expect(read("activity")?.map(({ id }) => id)).toEqual([
    shipment.id,
    change.id,
  ]);
  expect(read("changes")).toMatchObject([
    { id: change.id, paths: ["dispatch.ts"], diff: ["+ use cutoff"] },
    { id: shipment.id, manifest: [pull] },
  ]);
  expect(JSON.stringify(read("changes"))).not.toContain(
    "arbitrary event fields"
  );
});
