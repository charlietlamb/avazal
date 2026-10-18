import type { ReactNode } from "react";
import { ThreadListPane } from "@/components/mail/thread-list-pane";
import { useMailUi } from "@/mail/use-mail-ui";
import type { ViewId } from "@/mail/views";

export function MailWorkspace({
  view,
  children,
}: {
  readonly view: ViewId;
  readonly children: ReactNode;
}) {
  const { state } = useMailUi();
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      {state.listCollapsed ? null : <ThreadListPane view={view} />}
      <section className="flex min-w-0 flex-1 flex-col">{children}</section>
    </div>
  );
}
