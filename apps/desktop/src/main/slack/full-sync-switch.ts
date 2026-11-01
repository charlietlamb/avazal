import { readFileSync, writeFileSync } from "node:fs";
import { SlackWorkspaceRef } from "@avazal/schema/desktop";
import { Either, Option, Schema } from "effect";

const decodeEntries = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Array(Schema.Unknown))
);
const decodeRef = Schema.decodeUnknownOption(SlackWorkspaceRef);

const readOff = (file: string): readonly SlackWorkspaceRef[] =>
  Either.getRight(Either.try(() => readFileSync(file, "utf8"))).pipe(
    Option.flatMap(decodeEntries),
    Option.map((entries) =>
      entries.flatMap((entry) => Option.toArray(decodeRef(entry)))
    ),
    Option.getOrElse(() => [])
  );

export const makeFullSyncSwitch = (file: string) => {
  let off = readOff(file);
  const save = () => {
    Either.try(() => writeFileSync(file, JSON.stringify(off)));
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
