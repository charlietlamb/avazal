import type { MemberProfile } from "@avazal/schema/chat-api";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { useQueries } from "@tanstack/react-query";
import { Schema } from "effect";
import { type ReactNode, useMemo } from "react";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { profileQuery } from "@/chat/directory-queries";
import {
  ChatDirectoryContext,
  useChatDirectory,
} from "@/components/chat/chat-context";
import { mentionedMemberIds } from "@/documents/document-mentions";

const isWorkspaceId = Schema.is(ChatWorkspaceId);

const loadedMembers = (
  results: readonly { readonly data?: MemberProfile | undefined }[]
) =>
  results.flatMap((result) =>
    result.data === undefined ? [] : [result.data.member]
  );

export function SlackDocumentDirectory({
  children,
  markdown,
  workspaceId,
}: {
  readonly children: ReactNode;
  readonly markdown: string;
  readonly workspaceId: string | undefined;
}) {
  const directory = useChatDirectory();
  const backend = useDirectoryBackend();
  const workspace =
    directory.workspaceId ??
    (workspaceId !== undefined && isWorkspaceId(workspaceId)
      ? workspaceId
      : null);
  const missing = useMemo(
    () =>
      mentionedMemberIds(markdown).filter((id) => !directory.members.has(id)),
    [markdown, directory.members]
  );
  const members = useQueries({
    queries: missing.map((id) =>
      profileQuery(backend, workspace, ExternalId.make(id))
    ),
    combine: loadedMembers,
  });
  const value = useMemo(
    () =>
      workspace === null
        ? directory
        : {
            ...directory,
            workspaceId: workspace,
            withFiles: directory.workspaceId === null || directory.withFiles,
            members: new Map([
              ...members.map((member) => [member.externalId, member] as const),
              ...directory.members,
            ]),
          },
    [directory, members, workspace]
  );
  return <ChatDirectoryContext value={value}>{children}</ChatDirectoryContext>;
}
