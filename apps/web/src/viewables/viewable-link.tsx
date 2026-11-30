import type { ComponentProps } from "react";
import { isPlainClick } from "@/lib/input/plain-click";
import { useOpenViewable } from "@/viewables/use-open-viewable";

/* Click opens the side panel; ⌘-click and middle-click follow the web link. */
export function ViewableLink({
  href,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick"> & {
  readonly href: string;
}) {
  const open = useOpenViewable();
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault();
          open(href, event.currentTarget);
        }
      }}
    />
  );
}
