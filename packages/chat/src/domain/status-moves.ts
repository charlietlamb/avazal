import { ChatAccountStatus, WorkspaceStatus } from "@avazal/schema/chat/chat";

const WORKSPACE_MOVES = {
  connecting: ["live", "disconnected"],
  live: ["disconnected"],
  disconnected: ["connecting"],
} as const satisfies Record<WorkspaceStatus, readonly WorkspaceStatus[]>;

/* Relinking through OAuth is the only way back to active, including from revoked. */
const ACCOUNT_MOVES = {
  active: ["reauth", "revoked"],
  reauth: ["active", "revoked"],
  revoked: ["active"],
} as const satisfies Record<ChatAccountStatus, readonly ChatAccountStatus[]>;

export const canMoveWorkspace = (from: WorkspaceStatus, to: WorkspaceStatus) =>
  (WORKSPACE_MOVES[from] as readonly WorkspaceStatus[]).includes(to);

export const canMoveAccount = (
  from: ChatAccountStatus,
  to: ChatAccountStatus
) => (ACCOUNT_MOVES[from] as readonly ChatAccountStatus[]).includes(to);

export const workspaceSourcesOf = (to: WorkspaceStatus) =>
  WorkspaceStatus.literals.filter((from) => canMoveWorkspace(from, to));

export const accountSourcesOf = (to: ChatAccountStatus) =>
  ChatAccountStatus.literals.filter((from) => canMoveAccount(from, to));
