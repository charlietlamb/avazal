import { useState } from "react";
import { ChatDirectoryContext } from "@/components/chat/shell/chat-context";
import type { ReadObject } from "@/components/shared/shared-api";
import {
  sharedConversation,
  sharedDirectory,
} from "@/components/shared/shared-directory";
import { SharedDocBody } from "@/components/shared/shared-doc-body";
import { SharedFrame } from "@/components/shared/shared-frame";
import { sharedQuery } from "@/components/shared/shared-queries";
import { SharedRunBody } from "@/components/shared/shared-run-body";
import { useSharedStream } from "@/components/shared/use-shared-stream";

export function SharedReadPage({
  id,
  object,
}: {
  readonly id: string;
  readonly object: ReadObject;
}) {
  const viewers = useSharedStream(id, sharedQuery(id).queryKey);
  const [shared] = useState(() => ({
    conversation: sharedConversation(object),
    directory: sharedDirectory(object, new Date()),
  }));
  return (
    <ChatDirectoryContext value={shared.directory}>
      <SharedFrame
        conversation={shared.conversation}
        id={id}
        object={object}
        viewers={viewers}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-6">
          {object._tag === "Doc" ? (
            <SharedDocBody doc={object} />
          ) : (
            <SharedRunBody run={object} />
          )}
        </div>
      </SharedFrame>
    </ChatDirectoryContext>
  );
}
