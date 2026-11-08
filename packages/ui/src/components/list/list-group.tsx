import { ListContext } from "@avazal/ui/lib/state/list-context";
import {
  LIST_DENSITY,
  LIST_HEADING,
} from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, use } from "react";

export function ListGroup({
  children,
  className,
  label,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: ReactNode;
}) {
  const { state } = use(ListContext);
  return (
    <li className={cn("flex flex-col not-first:pt-2", className)}>
      <h3 className={LIST_HEADING}>{label}</h3>
      <ul className={LIST_DENSITY[state.density].list}>{children}</ul>
    </li>
  );
}
