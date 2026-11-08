import { List } from "@avazal/ui/components/list/list";
import type { ListController } from "@avazal/ui/lib/state/list-context";
import { type ReactNode, useState } from "react";
import { RestingRowContext } from "@/mail/list/resting-row";
import { useMailUiStore } from "@/mail/state/use-mail-ui";

export function MailListProvider({
  children,
  resting,
}: {
  readonly children: ReactNode;
  readonly resting: string | null;
}) {
  const store = useMailUiStore();
  const [controller] = useState<ListController>(() => ({
    actions: {
      activate: (id) =>
        store.dispatch({ type: "opening", id, intent: "explicit" }),
      setCursor: (id) => store.dispatch({ type: "cursor", id }),
    },
    meta: {},
    state: {
      cursor: {
        get: () => store.getState().cursor,
        subscribe: store.subscribe,
      },
    },
  }));
  return (
    <List.Provider {...controller}>
      <RestingRowContext value={resting}>{children}</RestingRowContext>
    </List.Provider>
  );
}
