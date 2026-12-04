import { randomUUID } from "node:crypto";

export interface RunKey {
  readonly mode: string;
  readonly repeat: number;
  readonly run: string;
  readonly split: string;
  readonly startedAt: string;
  readonly tier: string;
}

export const runIdentity = (key: RunKey, uuid = randomUUID()) => ({
  runId: `${key.run}@${key.startedAt}#${uuid}`,
  file: `${key.run}-${key.tier}-${key.split}-${key.mode}-r${key.repeat}-${key.startedAt.replace(/[:.]/gu, "-")}-${uuid}.json`,
});
