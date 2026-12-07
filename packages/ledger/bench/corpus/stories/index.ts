import type { Story } from "../types";
import { addressed } from "./addressed";
import { agents } from "./agents";
import { canonical } from "./canonical";
import { crossChannel } from "./cross-channel";
import { customers } from "./customers";
import { hotfix } from "./hotfix";
import { lookalikes } from "./lookalikes";
import { noTicket } from "./no-ticket";
import { regressions } from "./regressions";
import { shapes } from "./shapes";
import { threads } from "./threads";

export const stories: readonly Story[] = [
  ...canonical,
  ...noTicket,
  ...hotfix,
  ...threads,
  ...regressions,
  ...shapes,
  ...lookalikes,
  ...customers,
  ...agents,
  ...crossChannel,
  ...addressed,
];
