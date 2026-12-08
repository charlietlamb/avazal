import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import {
  groupEvents,
  itemKey,
  navEvents,
  openRuns,
} from "@/ledger/features/log/group-events";
import { recordingRunSummary } from "@/ledger/features/log/recording-run";

const keysOf = (events: readonly EventView[]) =>
  groupEvents(events)
    .filter(({ kind }) => kind !== "day")
    .map(itemKey);

const recorded = (
  id: string,
  overrides: Partial<EventView> = {}
): EventView => ({
  id: `evt_${id}`,
  organizationId: "org_example",
  seq: 1,
  sourceId: "src_slack",
  subject: "source:src_slack",
  type: "avazal.source.target_added",
  actor: "member:alex",
  title: `Started recording #${id}`,
  data: { target: id, name: id, restricted: true },
  occurredAt: "2026-12-07T16:09:30.000Z",
  receivedAt: "2026-12-07T16:09:30.000Z",
  timeSource: "provided",
  refs: [],
  ...overrides,
});

test.each([
  "added",
  "removed",
])("folds adjacent recording events (%s) and restores original rows in order", (action) => {
  const type = `avazal.source.target_${action}`;
  const events = [
    recorded("latest", { type }),
    recorded("earlier", { type, occurredAt: "2026-12-07T16:09:00.000Z" }),
    { ...recorded("message"), type: "slack.message.posted" },
    recorded("single", { type }),
  ];
  const items = groupEvents(events);
  expect(keysOf(events)).toEqual([
    "run:evt_latest",
    "evt_message",
    "evt_single",
  ]);
  expect(
    navEvents(
      openRuns(items, () => true),
      undefined
    )
  ).toEqual(events);
});

test.each([
  ["different source", { sourceId: "src_other" }, {}],
  ["different actor", { actor: "member:sam" }, {}],
  ["missing actor", { actor: undefined }, { actor: undefined }],
  ["different action", { type: "avazal.source.target_removed" }, {}],
  ["different minute", { occurredAt: "2026-12-07T16:08:59.000Z" }, {}],
  ["missing channel", { data: {} }, { data: {} }],
] satisfies [
  string,
  Partial<EventView>,
  Partial<EventView>,
][])("keeps separate rows: %s", (_, first, second) => {
  expect(
    keysOf([recorded("first", first), recorded("second", second)])
  ).toEqual(["evt_first", "evt_second"]);
});

test("counts distinct channel IDs without exposing their names in the summary", () => {
  const latest = recorded("latest", {
    data: { target: "C01", name: "private-one" },
  });
  const again = recorded("again", {
    data: { target: "C01", name: "private-one" },
  });
  expect(recordingRunSummary(latest, [latest, again])).toEqual({
    verb: "started recording",
    parts: [{ kind: "word", text: "in 1 channel" }],
  });
});

test("an intervening deploy still separates recordings when its rows fold", () => {
  const deploy = (id: string, status: string): EventView => ({
    ...recorded(id),
    type: `slack.deployment.${status}`,
    subject: "slack-deploy:CSHIP:1764000000.000100",
  });
  expect(
    keysOf([
      deploy("done", "succeeded"),
      recorded("first"),
      deploy("started", "started"),
      recorded("second"),
    ])
  ).toEqual(["run:evt_done", "evt_first", "evt_second"]);
});
