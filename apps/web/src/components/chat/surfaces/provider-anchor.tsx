import type { ProviderLink } from "@avazal/schema/providers/link";
import type { ComponentProps } from "react";
import { openProviderLink } from "@/chat/connect/provider-links";
import { desktop } from "@/lib/desktop/desktop";

export function ProviderAnchor({
  link,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick" | "rel" | "target"> & {
  readonly link: ProviderLink;
}) {
  return (
    <a
      {...props}
      href={link.webUrl}
      onClick={
        desktop === null
          ? undefined
          : (event) => {
              event.preventDefault();
              openProviderLink(link);
            }
      }
      rel="noreferrer"
      target="_blank"
    />
  );
}
