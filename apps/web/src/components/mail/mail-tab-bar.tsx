import type { ReactNode } from "react";
import { DraftTabs, type OpenSend } from "@/components/mail/draft-tabs";
import { PaneToggle } from "@/components/shell/pane-toggle";
import { TabBar } from "@/components/tabs/tab-bar";
import type { Section } from "@/tabs/tab-schema";
import { useTabActions } from "@/tabs/use-tab-actions";

export function MailTabBar({
  activeId,
  composing = false,
  end,
  more,
  section = null,
  send = null,
}: {
  readonly activeId: string | null;
  readonly composing?: boolean;
  readonly end?: ReactNode;
  readonly more?: ReactNode;
  readonly section?: Section | null;
  readonly send?: OpenSend | null;
}) {
  const actions = useTabActions({ activeId });
  const drafting = composing || send !== null;
  return (
    <TabBar
      actions={actions}
      activeId={activeId}
      end={end}
      extra={drafting ? <DraftTabs composing={composing} send={send} /> : null}
      more={more}
      pane={<PaneToggle />}
      section={section}
    />
  );
}
