import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import type { CSSProperties } from "react";
import { MailCommandsProvider } from "@/components/mail/mail-commands-provider";
import { MailFrame, type MailFrameProps } from "@/components/mail/mail-frame";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { MailActionsProvider } from "@/mail/mail-actions";
import type { MailActions } from "@/mail/mail-state";

const SIDEBAR_STYLE = { "--sidebar-width": "232px" } as CSSProperties;

export interface MailScreenProps extends MailFrameProps {
  readonly actions: MailActions;
}

export function MailScreen({ actions, ...frame }: MailScreenProps) {
  const { inbox, thread } = frame;
  return (
    <MailActionsProvider actions={actions}>
      <MailUiProvider>
        <SidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={SIDEBAR_STYLE}
        >
          <MailCommandsProvider
            detail={thread.status === "ready" ? thread.detail : null}
            threads={inbox.status === "ready" ? inbox.page.threads : []}
          >
            <MailFrame {...frame} />
          </MailCommandsProvider>
        </SidebarProvider>
      </MailUiProvider>
    </MailActionsProvider>
  );
}
