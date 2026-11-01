import { readFileSync, writeFileSync } from "node:fs";
import type { SlackWorkspaceRef } from "@avazal/schema/desktop";

const isRef = (value: unknown): value is SlackWorkspaceRef =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as SlackWorkspaceRef).workspaceId === "string" &&
  typeof (value as SlackWorkspaceRef).teamId === "string";

const readOff = (file: string): readonly SlackWorkspaceRef[] => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed.filter(isRef) : [];
  } catch {
    return [];
  }
};

export const makeFullSyncSwitch = (file: string) => {
  let off = readOff(file);
  const save = () => {
    try {
      writeFileSync(file, JSON.stringify(off));
    } catch {
      return;
    }
  };
  return {
    offTeam: (teamId: string) => off.some((ref) => ref.teamId === teamId),
    offWorkspaces: () => off.map((ref) => ref.workspaceId),
    turnOff: (ref: SlackWorkspaceRef) => {
      off = [...off.filter((entry) => entry.teamId !== ref.teamId), ref];
      save();
    },
    turnOn: (teamId: string) => {
      off = off.filter((entry) => entry.teamId !== teamId);
      save();
    },
  };
};

export type FullSyncSwitch = ReturnType<typeof makeFullSyncSwitch>;
