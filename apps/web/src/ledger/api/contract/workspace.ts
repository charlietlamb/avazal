import type { JoinDomain } from "@/ledger/api/contract/account";
import type { PersonRef } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import type { SourceKind } from "@/ledger/api/contract/source";

export type Member = ServerOutput<"members.list">["items"][number];
export type Role = Member["role"];

export interface Invite {
  readonly email: string;
  readonly id: string;
  readonly role: Role;
}

export interface Workspace {
  readonly id: string;
  readonly joinByDomain: boolean;
  readonly joinDomain: string;
  readonly logo: string | null;
  readonly name: string;
}

export interface Session {
  readonly person: PersonRef;
  readonly role: Role;
  readonly workspace: Pick<Workspace, "id" | "logo" | "name">;
}

export interface SourceUsage {
  readonly count: number;
  readonly kind: SourceKind;
  readonly name: string;
}

export interface Usage {
  readonly bySource: readonly SourceUsage[];
  readonly total: number;
}

export interface WorkspaceView {
  readonly id: string;
  readonly join: JoinDomain;
  readonly logo: string | null;
  readonly name: string;
}
