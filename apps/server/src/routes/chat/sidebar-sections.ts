import { ChatSidebarEdits } from "@avazal/chat-sync/chat-sidebar-edits";
import { ChatSidebarImport } from "@avazal/chat-sync/chat-sidebar-import";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { SidebarEdit } from "@avazal/schema/chat-sidebar-edits";
import type { SlackSidebarSnapshot } from "@avazal/schema/chat-sidebar-sections";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";

const answered = answeredIn("ChatWriteApi");

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

export const chatImportSidebarSections = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: SlackSidebarSnapshot }) =>
  answered(
    "importSidebarSections",
    Effect.flatMap(
      Effect.zip(ChatSidebarImport, CurrentMember),
      ([sidebar, session]) =>
        sidebar.receive(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));

export const chatResetSidebarSections = ({ path }: WorkspacePath) =>
  answered(
    "resetSidebarSections",
    Effect.flatMap(
      Effect.zip(ChatSidebarImport, CurrentMember),
      ([sidebar, session]) => sidebar.reset(session, path.workspaceId)
    )
  ).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));

export const chatEditSidebarSections = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: SidebarEdit }) =>
  answered(
    "editSidebarSections",
    Effect.flatMap(
      Effect.zip(ChatSidebarEdits, CurrentMember),
      ([sidebar, session]) => sidebar.edit(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs({ workspaceId: path.workspaceId }));
