import {
  type Access,
  accessKindOf,
} from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import type { CliStatus } from "@avazal/schema/agents/devices/device";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import { Match } from "effect";

const joined = (parts: readonly string[]) => [...new Set(parts)].join(" · ");

export const credentialLabel = (credential: Connection) =>
  joined([HARNESS_INFO[credential.harness].name, credential.label]);

export const credentialDetail = (credential: Connection) =>
  joined([
    HARNESS_INFO[credential.harness].name,
    credential.label,
    credential.principal,
  ]);

export const sourceLabel = (source: RunSource) =>
  source._tag === "Direct" ? null : source.label;

export const keyOwner = (credential: Connection | undefined) => {
  if (credential === undefined) {
    return null;
  }
  return credential.mine ? "your key" : "team key";
};

const shortOf = (connection: Connection) =>
  routeCopy(connection.harness, accessKindOf(connection.access)).short;

const badgeParts = (connection: Connection) =>
  Match.valueTags(connection.access, {
    Key: ({ hint }) => [`${shortOf(connection)} ${hint}`],
    OAuth: () => [connection.principal],
    Routine: () => [shortOf(connection)],
    Device: ({ deviceName }) => [shortOf(connection), deviceName],
  });

const detailParts = (connection: Connection) =>
  Match.valueTags(connection.access, {
    Key: () => badgeParts(connection),
    OAuth: () => [shortOf(connection), connection.principal],
    Routine: () => [shortOf(connection), connection.label],
    Device: () => badgeParts(connection),
  });

export const accessBadge = (connection: Connection) =>
  joined([...(connection.shared ? ["Shared"] : []), ...badgeParts(connection)]);

export const sentence = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export const accessDetail = (connection: Connection) =>
  sentence(joined(detailParts(connection)));

export const deviceOf = (access: Access) =>
  access._tag === "Device" ? access : null;

export const onlineTone = (online: boolean) => (online ? "ok" : "neutral");

export const accessTone = (access: Access) => {
  const device = deviceOf(access);
  return device === null ? null : onlineTone(device.online);
};

export const cliLine = ({ version, signedIn, plan }: CliStatus) =>
  joined([
    ...(version === null ? [] : [version]),
    signedIn ? "signed in" : "signed out",
    ...(plan === null ? [] : [plan]),
  ]);

export const isUsable = (credential: Connection) => credential.status === "ok";
