import { List } from "@avazal/ui/components/list/list";
import { ListContext } from "@avazal/ui/lib/state/list-context";
import { type ReactNode, use, useSyncExternalStore } from "react";
import { MailLink } from "@/components/mail/shell/mail-link";
import { RestingRowContext } from "@/mail/list/resting-row";
import type { MailTarget } from "@/mail/state/mail-navigation";

const RESTING =
  "data-resting:bg-alpha-4 data-resting:ring-1 data-resting:ring-tab-edge data-resting:ring-inset";

export function MailRow({
  children,
  go,
  id,
  label,
  unread = false,
}: {
  readonly children: ReactNode;
  readonly go: MailTarget;
  readonly id: string;
  readonly label: string;
  readonly unread?: boolean;
}) {
  const { actions, state } = use(ListContext);
  const first = use(RestingRowContext);
  const isResting = () => first === id && state.cursor.get() === null;
  const resting = useSyncExternalStore(
    state.cursor.subscribe,
    isResting,
    isResting
  );
  return (
    <List.Row
      className={RESTING}
      data-design="row"
      data-resting={resting || undefined}
      data-thread={id}
      data-unread={unread || undefined}
      value={id}
    >
      <List.RowLink
        aria-label={label}
        onClick={() => actions.activate(id)}
        render={<MailLink go={go} />}
      />
      {children}
    </List.Row>
  );
}
