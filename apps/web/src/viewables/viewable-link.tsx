import type { ComponentProps } from "react";
import { isPlainClick } from "@/lib/input/plain-click";
import { useOpenViewable } from "@/viewables/use-open-viewable";
import type { Viewable } from "@/viewables/viewables";

/* Click opens the side panel; ⌘-click and middle-click follow the web link. */
export function ViewableLink({
  viewable,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick"> & {
  readonly viewable: Viewable;
}) {
  const open = useOpenViewable();
  return (
    <a
      {...props}
      href={viewable.href}
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault();
          open(viewable, event.currentTarget);
        }
      }}
    />
  );
}
