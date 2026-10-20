import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

const ROW =
  "flex h-[76px] flex-col gap-[3px] rounded-md px-3 py-2.5 outline-none hover:bg-selected/60 focus-visible:bg-selected/60 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset data-focused:bg-selected";

export function ListRow({
  children,
  cursorShown,
  go,
  id,
  selected,
}: {
  readonly children: ReactNode;
  readonly cursorShown: boolean;
  readonly go: MailTarget | null;
  readonly id: string;
  readonly selected: boolean;
}) {
  const dispatch = useMailUiDispatch();
  const cursor = useMailUiSelect((ui) => cursorShown && ui.cursor === id);
  if (go === null) {
    return (
      <li>
        <div className={ROW}>{children}</div>
      </li>
    );
  }
  return (
    <li>
      <MailLink
        aria-current={selected ? "true" : undefined}
        className={ROW}
        data-focused={selected || cursor || undefined}
        data-thread={id}
        go={go}
        onClick={() => dispatch({ type: "opening", id, intent: "explicit" })}
        onFocus={() => dispatch({ type: "cursor", id })}
      >
        {children}
      </MailLink>
    </li>
  );
}
