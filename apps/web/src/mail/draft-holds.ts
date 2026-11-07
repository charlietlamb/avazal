import {
  type Hold,
  type HoldExpiry,
  isLiveHold,
} from "@avazal/schema/calendar/holds";

export const HOLD_EXPIRIES: readonly {
  readonly expiry: HoldExpiry;
  readonly label: string;
}[] = [
  { expiry: "1d", label: "For 1 day" },
  { expiry: "3d", label: "For 3 days" },
  { expiry: "1w", label: "For a week" },
];

export const holdStates = (holds: readonly Hold[]) =>
  new Map(holds.map((hold) => [hold.label, hold.state]));

export const anyHeld = (holds: readonly Hold[]) =>
  holds.some(({ state }) => isLiveHold(state));

export const allHeld = (holds: readonly Hold[]) =>
  holds.length > 0 && holds.every(({ state }) => state === "Held");
