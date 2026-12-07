import { expect, test } from "bun:test";
import { busiestChannels } from "@/ledger/features/onboarding/busiest-channels";
import { targetItems } from "@/ledger/features/sources/target-item";

const CHANNELS = [
  {
    id: "C_EXT",
    name: "acme-shared",
    recorded: false,
    members: 90,
    shared: true,
  },
  { id: "C_GENERAL", name: "general", recorded: false, members: 31 },
  { id: "C_ENG", name: "eng", recorded: false, members: 14 },
  { id: "C_DESIGN", name: "design", recorded: false, members: 3 },
];

test("the default pick never includes a shared channel, however busy", () => {
  expect(busiestChannels(CHANNELS)).toEqual(["C_GENERAL", "C_ENG", "C_DESIGN"]);
});

test("shared channels are locked, labelled and sorted after internal ones", () => {
  const items = targetItems("slack", CHANNELS);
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
