import { Button } from "@avazal/ui/components/button";
import type { ReactNode } from "react";
import { DraftTabs, type OpenSend } from "@/components/mail/draft-tabs";
import { MoreIcon } from "@/components/mail/nav-icons";
import { PaneToggle } from "@/components/shell/pane-toggle";
import { NewTabButton } from "@/components/tabs/new-tab-button";
import { TabBar } from "@/components/tabs/tab-bar";
import { useMailNavigate } from "@/mail/mail-navigation";
import { useRunCommand } from "@/mail/use-run-command";
import type { Section } from "@/tabs/tab-model";
import { useOpenTab } from "@/tabs/use-open-tab";
import { useTabActions } from "@/tabs/use-tab-actions";

export function MailTabBar({
  activeId,
  composing = false,
  end,
  home,
  more,
  section = null,
  send = null,
}: {
  readonly activeId: string | null;
  readonly composing?: boolean;
  readonly end?: ReactNode;
  readonly home: ReactNode;
  readonly more?: ReactNode;
  readonly section?: Section | null;
  readonly send?: OpenSend | null;
}) {
  const run = useRunCommand();
  const navigate = useMailNavigate();
  const openTab = useOpenTab();
  const actions = useTabActions({
    activeId,
    onEmpty: () =>
      activeId === section ? openTab(null) : navigate({ thread: undefined }),
  });
  const drafting = composing || send !== null;
  return (
    <TabBar
      actions={actions}
      activeId={activeId}
      end={end}
      extra={drafting ? <DraftTabs composing={composing} send={send} /> : null}
      home={home}
      more={
        more ?? (
          <Button
            aria-label="More"
            className="text-icon"
            onClick={() => run("menu.toggle")}
            size="mail-icon"
            variant="ghost"
          >
            <MoreIcon />
          </Button>
        )
      }
      newTab={
        <NewTabButton label="New email" onClick={() => run("compose.open")} />
      }
      pane={<PaneToggle />}
      section={section}
    />
  );
}
