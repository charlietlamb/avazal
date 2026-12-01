import { DraftTabs, type OpenSend } from "@/components/mail/drafts/draft-tabs";
import { PaneToggle } from "@/components/shell/pane-toggle";
import { TabBar } from "@/components/tabs/strip/tab-bar";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";
import type { Section } from "@/tabs/store/tab-schema";

export function MailTabBar({
  activeId,
  composing = false,
  section = null,
  send = null,
}: {
  readonly activeId: string | null;
  readonly composing?: boolean;
  readonly section?: Section | null;
  readonly send?: OpenSend | null;
}) {
  const actions = useTabActions({ activeId });
  const drafting = composing || send !== null;
  return (
    <TabBar
      actions={actions}
      activeId={activeId}
      extra={drafting ? <DraftTabs composing={composing} send={send} /> : null}
      pane={<PaneToggle />}
      section={section}
    />
  );
}
