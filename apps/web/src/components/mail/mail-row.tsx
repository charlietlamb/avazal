import { List } from "@avazal/ui/components/list";
import { ListContext } from "@avazal/ui/lib/list-context";
import { type ReactNode, use, useSyncExternalStore } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";
import { RestingRowContext } from "@/mail/resting-row";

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
        className="focus-visible:ring-0"
        onClick={() => actions.activate(id)}
        render={<MailLink go={go} />}
      />
      {children}
    </List.Row>
  );
}
