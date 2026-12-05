import type { LinkApproach } from "../../arena/contract";
import { trail } from "./trail";

const BASE = {
  bar: 0.5,
  channelDays: 1 / 12,
  inherit: false,
  judged: true,
  keep: 6,
  partKeep: 3,
};
const THREADED = { ...BASE, channelDays: 14, inherit: true };
const DEV_FIT = { ...THREADED, devFit: { ticketBar: 0.9 } };

export const variants: Readonly<Record<string, LinkApproach>> = {
  cues: trail("trail-cues", { ...BASE, judged: false }),
  judged: trail("trail-judged", BASE),
  threaded: trail("trail-threaded", THREADED),
  "dev-fit": trail("trail-dev-fit", DEV_FIT),
};

export default variants.judged as LinkApproach;
