import { expect, test } from "bun:test";
import { busiestChannels } from "@/ledger/features/onboarding/busiest-channels";
import { slackScopeItems } from "@/ledger/features/sources/slack-scope-item";

const CHANNELS = [
  { id: "C_EXT", name: "acme-shared", memberCount: 90, shared: true },
  { id: "C_GENERAL", name: "general", memberCount: 31 },
  { id: "C_ENG", name: "eng", memberCount: 14 },
  { id: "C_DESIGN", name: "design", memberCount: 3 },
];

test("the default pick never includes a shared channel, however busy", () => {
  expect(busiestChannels(CHANNELS)).toEqual(["C_GENERAL", "C_ENG", "C_DESIGN"]);
});

test("shared channels are locked, labelled and sorted after internal ones", () => {
  const items = slackScopeItems(CHANNELS);
  expect(items.map(({ id }) => id)).toEqual([
    "C_GENERAL",
    "C_ENG",
    "C_DESIGN",
    "C_EXT",
  ]);
  expect(items.at(-1)).toMatchObject({
    meta: "Shared",
    locked: "Shared with another workspace, can’t be recorded",
  });
  expect(items[0]?.locked).toBeUndefined();
});
