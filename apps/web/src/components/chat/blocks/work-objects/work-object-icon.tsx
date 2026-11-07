import type {
  MessageAuthor,
  WorkObject,
} from "@avazal/schema/chat/messages/message";
import { speakerOf } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SourceIcon } from "@/components/chat/sources/source-icon";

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
