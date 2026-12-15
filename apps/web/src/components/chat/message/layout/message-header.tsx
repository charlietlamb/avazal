import type { ReactNode } from "react";

import { MessageAuthor } from "@/components/chat/message/layout/message-author";
import { MessageTime } from "@/components/chat/message/layout/message-time";
import { MessageEdited } from "@/components/chat/message/message-edited";

export function MessageHeader({ children }: { readonly children?: ReactNode }) {
  return (
    <div
      className="flex h-5 shrink-0 items-center gap-1.5"
      data-message-header=""
    >
      {children ?? (
        <>
          <MessageAuthor />
          <MessageTime />
          <MessageEdited />
        </>
      )}
    </div>
  );
}
