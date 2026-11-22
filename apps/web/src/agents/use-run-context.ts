import {
  threadQuote,
  withoutImages,
} from "@avazal/schema/agents/runs/message-quote";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQuery } from "@tanstack/react-query";
import { runKeys } from "@/agents/agents-queries";
import { useChatImages } from "@/agents/use-chat-images";
import { repliesQuery } from "@/chat/data/chat-queries";
import { speakerOf } from "@/chat/directory/chat-directory";
import { isImageFile } from "@/chat/media/file-kinds";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export interface RunContext {
  readonly message: ChatMessage;
  readonly replyInThread: boolean;
  readonly source: RunSource;
}

export function useRunContext(context: RunContext | undefined) {
  const { members, workspaceId } = useChatDirectory();
  const imagesOf = useChatImages();
  const rootId = context?.message.thread?.rootId ?? null;
  const thread = useQuery(
    repliesQuery(
      workspaceId,
      rootId === null ? null : (context?.message.conversationId ?? null),
      rootId
    )
  );
  const messages = thread.isSuccess
    ? [thread.data.root, ...thread.data.replies]
    : [context?.message].filter((message) => message !== undefined);
  const live = messages.filter((message) => message.deletedAt === null);
  const files = live.flatMap((message) => message.files).filter(isImageFile);
  const images = useQuery({
    queryKey: runKeys.images(files.map((file) => file.id)),
    queryFn: () => imagesOf(files),
    enabled: files.length > 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const attached = images.data ?? [];
  const nameOf = (message: ChatMessage) =>
    speakerOf(message.author, members).name;
  return {
    images: attached,
    loading:
      (rootId !== null && thread.isPending) ||
      (files.length > 0 && images.isPending),
    quote:
      (attached.length > 0 && threadQuote(live.map(withoutImages), nameOf)) ||
      threadQuote(live, nameOf),
  };
}
