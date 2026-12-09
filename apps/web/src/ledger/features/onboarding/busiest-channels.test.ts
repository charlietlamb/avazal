import { expect, test } from "bun:test";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { busiestChannels } from "@/ledger/features/onboarding/busiest-channels";
import { targetItems } from "@/ledger/features/sources/target-item";

const CHANNELS = [
  {
    id: "C_EXT",
    name: "acme-shared",
    recorded: false,
    members: 90,
    restricted: true,
  },
  { id: "C_GENERAL", name: "general", recorded: false, members: 31 },
  { id: "C_ENG", name: "eng", recorded: false, members: 14 },
  { id: "C_DESIGN", name: "design", recorded: false, members: 3 },
];

test("the default pick never includes a members-only channel, however busy", () => {
  expect(busiestChannels(CHANNELS)).toEqual(["C_GENERAL", "C_ENG", "C_DESIGN"]);
});

test("members-only channels can be chosen and say who can read them", () => {
  const items = targetItems("slack", CHANNELS);
  expect(items[0]).toMatchObject({
    id: "C_EXT",
    meta: "90 members",
    icon: LockSimpleIcon,
  });
  expect(items[1]?.meta).toBe("31 members");
});
