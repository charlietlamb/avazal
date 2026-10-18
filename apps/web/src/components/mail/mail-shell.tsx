import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import type { CSSProperties, ReactNode } from "react";
import { MailCommandsProvider } from "@/components/mail/mail-commands-provider";
import { MailOverlays } from "@/components/mail/mail-overlays";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailTopBar } from "@/components/mail/mail-top-bar";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";

const SIDEBAR_STYLE = { "--sidebar-width": "232px" } as CSSProperties;

export function MailShell({ children }: { readonly children: ReactNode }) {
  return (
    <MailUiProvider>
      <SidebarProvider className="bg-background text-xs" style={SIDEBAR_STYLE}>
        <MailCommandsProvider>
          <MailSidebar />
          <div className="flex min-w-0 flex-1 flex-col pr-2 pb-2 md:peer-data-[state=collapsed]:pl-2">
            <MailTopBar />
            <main className="flex min-h-0 flex-1 overflow-clip rounded-xl bg-panel shadow-panel">
              {children}
            </main>
          </div>
          <MailOverlays />
        </MailCommandsProvider>
      </SidebarProvider>
    </MailUiProvider>
  );
}
