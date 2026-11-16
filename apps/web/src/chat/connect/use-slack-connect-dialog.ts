import type { Conversation, Workspace } from "@avazal/schema/chat/chat";
import type {
  ConnectCommand,
  ConnectInvite,
} from "@avazal/schema/chat/connections/connect";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  type ConnectBackend,
  liveConnectBackend,
} from "../api/slack-connect-api";
import { useOperationOutcome } from "../data/use-operation-outcome";
import { fromAdminInvite } from "./admin-invitation";

export type ConnectView =
  | { readonly kind: "list" }
  | { readonly kind: "invitation"; readonly id: ExternalId }
  | {
      readonly kind: "review";
      readonly command: ConnectCommand;
      readonly summary: string;
    };

const LIST: ConnectView = { kind: "list" };

const eligibleChannel = (channel: Conversation, workspace: Workspace) =>
  channel.workspaceId === workspace.id &&
  (channel.kind === "channel" || channel.kind === "private") &&
  !channel.archived;

const uniqueById = <T extends { readonly id: ExternalId }>(
  rows: readonly T[]
) => [...new Map(rows.map((row) => [row.id, row])).values()];

export function useSlackConnectDialog(
  workspace: Workspace,
  backend: ConnectBackend = liveConnectBackend
) {
  const { conversations } = useChatDirectory();
  const [view, setView] = useState<ConnectView>(LIST);
  const source = backend === liveConnectBackend ? "live" : "preview";
  const read = backend.invitations;
  const session = useQuery({
    queryKey: ["slack-connect-invitations", workspace.id, source],
    queryFn: read === null ? skipToken : () => read(workspace.id),
    staleTime: 60_000,
    retry: false,
    meta: INLINE_ERRORS,
    refetchOnWindowFocus: false,
  });
  const query = useInfiniteQuery({
    queryKey: ["slack-connect-invites", workspace.id, source],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => backend.read(workspace.id, pageParam),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 60_000,
    retry: false,
    meta: INLINE_ERRORS,
    refetchOnWindowFocus: false,
  });
  const refresh = () => {
    query.refetch().catch(() => undefined);
    if (read !== null) {
      session.refetch().catch(() => undefined);
    }
  };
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
      setView(LIST);
      refresh();
    },
  });
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const onReview = (command: ConnectCommand, summary: string) => {
    save.reset();
    setView({ kind: "review", command, summary });
  };
  const adminInvites: readonly ConnectInvite[] = uniqueById(
    query.data?.pages.flatMap((page) => page.invites) ?? []
  );
  const invitations =
    session.data ?? (read === null ? adminInvites.map(fromAdminInvite) : []);
  const listed = read === null ? query.isSuccess : session.isSuccess;
  return {
    view,
    open: (id: ExternalId) => setView({ kind: "invitation", id }),
    back: () => setView(LIST),
    refresh,
    refreshing: query.isFetching || session.isFetching,
    query,
    session,
    listed,
    install,
    save,
    unresolved,
    onRejected,
    onReview,
    canInvite: query.data?.pages[0]?.canInvite === true,
    morePages: query.hasNextPage && read === null,
    invitations,
    adminInvite: (id: ExternalId) =>
      adminInvites.find((invite) => invite.id === id),
    channels: [...conversations.values()].filter((channel) =>
      eligibleChannel(channel, workspace)
    ),
  };
}
