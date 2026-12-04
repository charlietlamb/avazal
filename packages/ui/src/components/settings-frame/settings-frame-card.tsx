import { List } from "@avazal/ui/components/list/list";
import type { ListDensity } from "@avazal/ui/lib/styles/navigation/list-styles";
import type { ReactNode } from "react";

export function SettingsFrameCard({
  children,
  density = "divided",
  title,
  trailing,
}: {
  readonly children: ReactNode;
  readonly density?: Extract<ListDensity, "divided" | "relaxed">;
  readonly title?: string;
  readonly trailing?: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <List density={density}>
        {title ? (
          <li className="flex h-10 items-center justify-between gap-4 px-4">
            <h2 className="font-medium text-ink text-label leading-5">
              {title}
            </h2>
            {trailing ? (
              <span className="text-ink-faint text-xs leading-4">
                {trailing}
              </span>
            ) : null}
          </li>
        ) : null}
        {children}
      </List>
    </section>
  );
}
