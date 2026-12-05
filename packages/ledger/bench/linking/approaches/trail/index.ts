import type { LinkApproach } from "../../arena/contract";
import { trail } from "./trail";

const BASE = { bar: 0.5, judged: true, keep: 6 };

export const variants: Readonly<Record<string, LinkApproach>> = {
  cues: trail("trail-cues", { ...BASE, judged: false }),
  judged: trail("trail-judged", BASE),
};

export default variants.judged as LinkApproach;
