import { expect, test } from "bun:test";
import { HashIcon, LockSimpleIcon } from "@phosphor-icons/react";
import type { ConnectionSource, Target } from "@/ledger/api/contract/source";
import {
  SLACK_CONNECT,
  targetItems,
} from "@/ledger/features/sources/target-item";
import {
  confirmLabelOf,
  tabDetail,
  targetTabsOf,
} from "@/ledger/features/sources/target-tabs";

const slackSource = (
  status: ConnectionSource["status"],
  slack: { readonly connected: boolean; readonly organization: boolean }
) =>
  ({
    id: "src_slack",
    name: "Avazal test",
    kind: "slack",
    status,
    enabled: true,
    owner: { name: "Fixture Admin", id: "per_fixture" },
    visibility: "workspace",
    createdAt: "2026-12-06T10:00:00.000Z",
    slack: { teamId: "T_FIXTURE", people: 1, ...slack },
  }) as ConnectionSource;

const slack = (connected: boolean, organization: boolean) =>
  slackSource("live", { connected, organization });

test("an admin always gets both tabs, marking which connections exist", () => {
  expect(targetTabsOf(slack(true, true), true)).toEqual([
    { value: "personal", connected: true },
    { value: "organization", connected: true },
  ]);
  expect(targetTabsOf(slack(true, false), true)).toEqual([
    { value: "personal", connected: true },
    { value: "organization", connected: false },
  ]);
  expect(targetTabsOf(slack(false, true), true)).toEqual([
    { value: "personal", connected: false },
    { value: "organization", connected: true },
  ]);
});

test("a member only ever gets their personal connection, so no tabs", () => {
  expect(targetTabsOf(slack(true, true), false)).toEqual([
    { value: "personal", connected: true },
  ]);
});

test("a revoked personal connection shows as not connected", () => {
  const revoked = slackSource("revoked", {
    connected: true,
    organization: false,
  });
  expect(targetTabsOf(revoked, false)).toEqual([
    { value: "personal", connected: false },
  ]);
});

test("a connected tab shows its count and a missing one reads Off", () => {
  expect(tabDetail({ value: "personal", connected: true }, 4)).toBe("4");
  expect(tabDetail({ value: "organization", connected: false }, 0)).toBe("Off");
});

test("the organization tab joins channels and the personal tab keeps its label", () => {
  expect(confirmLabelOf("organization", "Save")).toBe("Join channels");
  expect(confirmLabelOf("personal", "Save")).toBe("Save");
  expect(confirmLabelOf(undefined, "Start recording")).toBe("Start recording");
});

const CHANNELS: readonly Target[] = [
  { id: "C1", name: "shipped", recorded: true, joined: true },
  { id: "C2", name: "incidents", recorded: false, joined: false },
  { id: "C3", name: "leads", recorded: false, restricted: true, members: 4 },
  {
    id: "C4",
    name: "partner",
    recorded: true,
    restricted: true,
    shared: true,
  },
];

test("personal rows lock private channels and tag only Slack Connect ones", () => {
  const items = targetItems("slack", CHANNELS, "personal");
  expect(items.map(({ meta }) => meta)).toEqual([
    undefined,
    undefined,
    undefined,
    SLACK_CONNECT,
  ]);
  expect(items.map(({ icon }) => icon)).toEqual([
    HashIcon,
    HashIcon,
    LockSimpleIcon,
    HashIcon,
  ]);
  expect(items.every(({ pendingMeta }) => pendingMeta === undefined)).toBe(
    true
  );
});

test("organization rows say Joined, or Will join once picked", () => {
  const [shipped, incidents] = targetItems("slack", CHANNELS, "organization");
  expect(shipped).toMatchObject({ meta: "Joined" });
  expect(incidents).toMatchObject({ pendingMeta: "Will join" });
  expect(incidents?.meta).toBeUndefined();
});

test("organization rows fall back to recorded when the API omits joined", () => {
  const [recorded, fresh] = targetItems(
    "slack",
    [
      { id: "C1", name: "a", recorded: true },
      { id: "C2", name: "b", recorded: false },
    ],
    "organization"
  );
  expect(recorded).toMatchObject({ meta: "Joined" });
  expect(fresh).toMatchObject({ pendingMeta: "Will join" });
});
