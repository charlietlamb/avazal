import type { Hold, HoldExpiry, HoldStateTag } from "@avazal/schema/holds";

export const HOLD_EXPIRIES: readonly {
  readonly expiry: HoldExpiry;
  readonly label: string;
}[] = [
  { expiry: "1d", label: "For 1 day" },
  { expiry: "3d", label: "For 3 days" },
  { expiry: "1w", label: "For a week" },
];

const LIVE: readonly HoldStateTag[] = ["Requested", "Held"];

export const holdStates = (holds: readonly Hold[]) =>
  new Map(holds.map((hold) => [hold.label, hold.state]));

export const anyHeld = (holds: readonly Hold[]) =>
  holds.some(({ state }) => LIVE.includes(state));

export const allHeld = (holds: readonly Hold[]) =>
  holds.length > 0 && holds.every(({ state }) => state === "Held");
