import type { Conversation, Workspace } from "@avazal/schema/chat/chat";
import type { ConnectCommand } from "@avazal/schema/chat/connections/connect";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  type ConnectBackend,
  liveConnectBackend,
} from "../api/slack-connect-api";
import { useOperationOutcome } from "../data/use-operation-outcome";

const eligibleChannel = (channel: Conversation, workspace: Workspace) =>
  channel.workspaceId === workspace.id &&
  (channel.kind === "channel" || channel.kind === "private") &&
  !channel.archived;

export function useSlackConnectDialog(
  workspace: Workspace,
  backend: ConnectBackend = liveConnectBackend
) {
  const { conversations } = useChatDirectory();
  const [review, setReview] = useState<{
    command: ConnectCommand;
    summary: string;
  } | null>(null);
  const query = useInfiniteQuery({
    queryKey: [
      "slack-connect-invites",
      workspace.id,
      backend === liveConnectBackend ? "live" : "preview",
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => backend.read(workspace.id, pageParam),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 60_000,
    retry: false,
    meta: INLINE_ERRORS,
    refetchOnWindowFocus: false,
  });
  const install = useMutation({
    mutationFn: backend.install,
    retry: false,
    meta: INLINE_ERRORS,
  });
  const save = useMutation({
    mutationFn: (command: ConnectCommand) =>
      backend.write(workspace.id, command),
    retry: false,
    meta: INLINE_ERRORS,
    onSuccess: () => {
      setReview(null);
      query.refetch().catch(() => undefined);
    },
  });
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const onReview = (command: ConnectCommand, summary: string) => {
    save.reset();
    setReview({ command, summary });
  };
  const canInvite = query.data?.pages[0]?.canInvite === true;
  const invites = [
    ...new Map(
      query.data?.pages
        .flatMap((page) => page.invites)
        .map((invite) => [invite.id, invite]) ?? []
    ).values(),
  ];
  const channels = [...conversations.values()].filter((channel) =>
    eligibleChannel(channel, workspace)
  );
  return {
    review,
    setReview,
    query,
    install,
    save,
    unresolved,
    onRejected,
    onReview,
    canInvite,
    invites,
    channels,
  };
}
