import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

const ROW =
  "group/row flex h-9 items-center gap-2.5 rounded-md px-3 outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset data-focused:bg-alpha-4 data-focused:ring-1 data-focused:ring-tab-edge data-focused:ring-inset";

export function ListRow({
  actions = null,
  children,
  className,
  cursorShown,
  first = false,
  design,
  go,
  id,
  selected,
  unread = false,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly cursorShown: boolean;
  readonly first?: boolean;
  readonly design: string;
  readonly go: MailTarget | null;
  readonly id: string;
  readonly selected: boolean;
  readonly unread?: boolean;
}) {
  const dispatch = useMailUiDispatch();
  const cursor = useMailUiSelect((ui) => cursorShown && ui.cursor === id);
  const resting = useMailUiSelect(
    (ui) => cursorShown && ui.cursor === null && first
  );
  if (go === null) {
    return (
      <li>
        <div className={ROW}>{children}</div>
      </li>
    );
  }
  return (
    <li className="group/item relative">
      <MailLink
        aria-current={selected ? "true" : undefined}
        className={cn(ROW, className)}
        data-cursor={cursor || undefined}
        data-design={design}
        data-focused={selected || cursor || resting || undefined}
        data-thread={id}
        data-unread={unread || undefined}
        go={go}
        onClick={() => dispatch({ type: "opening", id, intent: "explicit" })}
        onFocus={() => dispatch({ type: "cursor", id })}
      >
        {children}
      </MailLink>
      {actions}
    </li>
  );
}
