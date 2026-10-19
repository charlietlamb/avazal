import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import type { CSSProperties } from "react";
import { MailCommandsProvider } from "@/components/mail/mail-commands-provider";
import { MailFrame, type MailFrameProps } from "@/components/mail/mail-frame";
import { MailOverlays } from "@/components/mail/mail-overlays";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { MailActionsProvider } from "@/mail/mail-actions";
import type { MailActions } from "@/mail/mail-state";

const SIDEBAR_STYLE = { "--sidebar-width": "232px" } as CSSProperties;

export interface MailScreenProps extends MailFrameProps {
  readonly actions: MailActions;
}

export function MailScreen({ actions, ...frame }: MailScreenProps) {
  const { inbox, thread } = frame;
  const page = inbox.status === "ready" ? inbox.page : null;
  const detail = thread.status === "ready" ? thread.detail : null;
  return (
    <MailActionsProvider actions={actions}>
      <MailUiProvider>
        <SidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={SIDEBAR_STYLE}
        >
          <MailCommandsProvider detail={detail} threads={page?.threads ?? []}>
            <MailFrame {...frame} />
            <MailOverlays
              detail={detail}
              labels={page?.labels ?? []}
              threads={page?.threads ?? []}
            />
          </MailCommandsProvider>
        </SidebarProvider>
      </MailUiProvider>
    </MailActionsProvider>
  );
}
