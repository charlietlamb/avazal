import type { ReactNode } from "react";
import { Composer } from "@/components/chat/composer/frame/composer";

export function ConversationComposerCard({
  children,
  header,
}: {
  readonly children?: ReactNode;
  readonly header?: ReactNode;
}) {
  return (
    <Composer.Card>
      {header}
      <Composer.Scheduled />
      <Composer.Body>
        <Composer.Input />
        <Composer.Attachments />
        {children}
        <Composer.Toolbar>
          <Composer.Plus />
          <Composer.Emoji />
          <Composer.More />
          <Composer.Agent />
          <Composer.Spacer />
          <Composer.Waiting />
          <Composer.Send />
        </Composer.Toolbar>
      </Composer.Body>
    </Composer.Card>
  );
}
