import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import type { MailTarget } from "@/mail/mail-navigation";
import { useMailUi } from "@/mail/use-mail-ui";

export function ListRow({
  children,
  focused,
  go,
  id,
  selected,
}: {
  readonly children: ReactNode;
  readonly focused: boolean;
  readonly go: MailTarget;
  readonly id: string;
  readonly selected: boolean;
}) {
  const { dispatch } = useMailUi();
  return (
    <li>
      <MailLink
        aria-current={selected ? "true" : undefined}
        className="flex flex-col gap-[3px] rounded-lg px-3 py-2.5 outline-none transition-colors duration-100 hover:bg-selected/60 focus-visible:bg-selected/60 data-focused:bg-selected"
        data-focused={focused || undefined}
        data-thread={id}
        go={go}
        onFocus={() => dispatch({ type: "cursor", id })}
      >
        {children}
      </MailLink>
    </li>
  );
}
