import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { DesktopIcon } from "@phosphor-icons/react";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { useServiceLabel } from "@/components/chat/shell/chat-context";

export function DesktopOnlyTab({ subject }: { readonly subject: string }) {
  const provider = useServiceLabel() ?? "Slack";
  return (
    <EmptyState variant="list">
      <EmptyState.Icon>
        <DesktopIcon aria-hidden="true" />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>{subject} need the desktop app</EmptyState.Title>
        <EmptyState.Description>
          {`Avazal reads them through your ${provider} sign-in on desktop.`}
        </EmptyState.Description>
      </EmptyState.Content>
      <LinkOutNote className="pt-2">Open in {provider}</LinkOutNote>
    </EmptyState>
  );
}
