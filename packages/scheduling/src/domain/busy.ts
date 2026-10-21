import type { Interval } from "./interval";

export type BusyWeight = "focus" | "hard" | "hold" | "soft";

export interface Busy {
  readonly interval: Interval;
  readonly weight: BusyWeight;
}
