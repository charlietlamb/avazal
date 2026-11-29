import { useState } from "react";
import { ChatDirectoryContext } from "@/components/chat/shell/chat-context";
import type {
  PresenceViewer,
  ReadObject,
  SharedDocObject,
} from "@/components/shared/shared-api";
import {
  sharedConversation,
  sharedDirectory,
} from "@/components/shared/shared-directory";
import { SharedDocBody } from "@/components/shared/shared-doc-body";
import { SharedFrame } from "@/components/shared/shared-frame";
import { sharedQuery } from "@/components/shared/shared-queries";
import { SharedRunBody } from "@/components/shared/shared-run-body";
import { useSharedStream } from "@/components/shared/use-shared-stream";

const BODY = "min-h-0 flex-1 overflow-y-auto px-6";

function SharedDocPage({
  doc,
  id,
  viewers,
}: {
  readonly doc: SharedDocObject;
  readonly id: string;
  readonly viewers: readonly PresenceViewer[];
}) {
  const [shared] = useState(() => ({
    conversation: sharedConversation(doc),
    directory: sharedDirectory(doc, new Date()),
  }));
  return (
    <ChatDirectoryContext value={shared.directory}>
      <SharedFrame
        conversation={shared.conversation}
        id={id}
        object={doc}
        viewers={viewers}
      >
        <div className={BODY}>
          <SharedDocBody doc={doc} />
        </div>
      </SharedFrame>
    </ChatDirectoryContext>
  );
}

export function SharedReadPage({
  id,
  object,
}: {
  readonly id: string;
  readonly object: ReadObject;
}) {
  const viewers = useSharedStream(id, sharedQuery(id).queryKey);
  if (object._tag === "Doc") {
    return <SharedDocPage doc={object} id={id} viewers={viewers} />;
  }
  return (
    <SharedFrame conversation={null} id={id} object={object} viewers={viewers}>
      <div className={BODY}>
        <SharedRunBody run={object} />
      </div>
    </SharedFrame>
  );
}
