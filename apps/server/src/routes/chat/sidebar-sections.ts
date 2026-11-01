import type { Rejected } from "@avazal/chat/errors";
import { ChatSidebarEdits } from "@avazal/chat-sync/chat-sidebar-edits";
import { ChatSidebarImport } from "@avazal/chat-sync/chat-sidebar-import";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { SidebarEdit } from "@avazal/schema/chat-sidebar-edits";
import type { SlackSidebarSnapshot } from "@avazal/schema/chat-sidebar-sections";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";

const answered = answeredIn("ChatWriteApi");

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

const inWorkspace =
  (name: string) =>
  <A, R>(
    workspaceId: ChatWorkspaceId,
    use: (
      session: Session
    ) => Effect.Effect<A, { readonly _tag: "WriteNotFound" } | Rejected, R>
  ) =>
    answered(name, Effect.flatMap(CurrentMember, use)).pipe(
      Effect.annotateLogs({ workspaceId })
    );

export const chatImportSidebarSections = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: SlackSidebarSnapshot }) =>
  inWorkspace("importSidebarSections")(path.workspaceId, (session) =>
    Effect.flatMap(ChatSidebarImport, (sidebar) =>
      sidebar.receive(session, path.workspaceId, payload)
    )
  );

export const chatResetSidebarSections = ({ path }: WorkspacePath) =>
  inWorkspace("resetSidebarSections")(path.workspaceId, (session) =>
    Effect.flatMap(ChatSidebarImport, (sidebar) =>
      sidebar.reset(session, path.workspaceId)
    )
  );

export const chatEditSidebarSections = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: SidebarEdit }) =>
  inWorkspace("editSidebarSections")(path.workspaceId, (session) =>
    Effect.flatMap(ChatSidebarEdits, (sidebar) =>
      sidebar.edit(session, path.workspaceId, payload)
    )
  );
