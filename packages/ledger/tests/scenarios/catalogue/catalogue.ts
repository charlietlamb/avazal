import { board } from "../stories/board";
import { bots } from "./bots";
import { customerPromises } from "./customer-promises";
import { decisionRows } from "./decision-rows";
import { judgeModes } from "./judge-modes";
import { lifecycle } from "./lifecycle";
import { parkedRows } from "./parked-rows";
import { people } from "./people";
import { resolveCues } from "./resolve-cues";
import type { Scenario } from "./scenario";
import { tellWordings } from "./tell";

export const catalogue: readonly Scenario[] = [
  ...decisionRows,
  ...parkedRows,
  ...resolveCues,
  ...tellWordings,
  ...customerPromises,
  ...people,
  ...lifecycle,
  ...judgeModes,
  ...bots,
  board,
];
