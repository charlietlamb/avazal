import { Layer } from "effect";
import { BrainL0Live } from "./brain-l0";
import { BrainL1Live } from "./brain-l1";
import { BrainL2Live } from "./brain-l2";
import { BrainL3Live } from "./brain-l3";
import { BrainL4Live } from "./brain-l4";
import { BrainL5Live } from "./brain-l5";
import { BrainL6Live } from "./brain-l6";
import { BrainL7Live } from "./brain-l7";

export const BrainLanesLive = Layer.mergeAll(
  BrainL1Live,
  BrainL3Live,
  BrainL4Live,
  BrainL5Live,
  BrainL6Live,
  BrainL7Live
).pipe(Layer.provideMerge(BrainL0Live), Layer.provideMerge(BrainL2Live));
