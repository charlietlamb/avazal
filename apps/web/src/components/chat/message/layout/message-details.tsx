import type { ReactNode } from "react";
import { MessageAmbient } from "@/components/chat/message/ambient/message-ambient";
import { MessageBody } from "@/components/chat/message/layout/message-body";
import type { MessageTone } from "@/components/chat/message/layout/message-payload";
import { MessageBroadcast } from "@/components/chat/message/message-broadcast";
import { MessageRuns } from "@/components/chat/message/message-runs";

export function MessageDetails({
  children,
  tone,
}: {
  readonly children?: ReactNode;
  readonly tone?: MessageTone;
}) {
  return (
    <>
      <MessageBroadcast />
      <MessageBody tone={tone} />
      <MessageAmbient />
      <MessageRuns />
      {children}
    </>
  );
}
