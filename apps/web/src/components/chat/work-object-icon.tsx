import type {
  MessageAuthor,
  WorkObject,
} from "@avazal/schema/chat/messages/message";
import { speakerOf } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SourceIcon } from "@/components/chat/source-icon";

export function WorkObjectIcon({
  author,
  workObject,
}: {
  readonly author: MessageAuthor;
  readonly workObject: WorkObject;
}) {
  const { members } = useChatDirectory();
  const ownApp =
    author._tag === "App" &&
    (workObject.appId === null || workObject.appId === author.appId);
  return ownApp ? (
    <ChatAvatar
      className="shrink-0"
      size="md"
      speaker={speakerOf(author, members)}
    />
  ) : (
    <SourceIcon className="size-9 rounded-md" url={null} />
  );
}
