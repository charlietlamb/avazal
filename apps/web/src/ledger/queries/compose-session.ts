import type { JoinDomain } from "@/ledger/api/contract/account";
import type { PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import type { Session, WorkspaceView } from "@/ledger/api/contract/workspace";

type Settings = ServerOutput<"settings.get">;
type Members = ServerOutput<"members.list">;

const FALLBACK_NAME = "You";

const viewerOf = (settings: Settings, members: Members): PersonRef => {
  const member = members.items.find(
    (candidate) => candidate.personId === settings.person
  );
  return {
    id: settings.person as PersonRef["id"],
    name: member?.name ?? FALLBACK_NAME,
    ...(member?.image ? { image: member.image } : {}),
  };
};

export const composeSession = (
  settings: Settings,
  members: Members
): Session => ({
  person: viewerOf(settings, members),
  role: settings.role,
  workspace: {
    id: settings.id,
    logo: settings.logo ?? null,
    name: settings.name,
  },
});

export const composeWorkspace = (
  settings: Settings,
  join: JoinDomain
): WorkspaceView => ({
  id: settings.id,
  join,
  logo: settings.logo ?? null,
  name: settings.name,
});
