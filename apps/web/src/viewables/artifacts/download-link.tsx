import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import type { ReactNode } from "react";

export function DownloadLink({
  children,
  href,
  name,
}: {
  readonly children: ReactNode;
  readonly href: string;
  readonly name: string;
}) {
  return (
    <a
      aria-label={`Download ${name}`}
      className={ICON_BUTTON_LOOKS.header}
      download={name}
      href={href}
      title="Download"
    >
      {children}
    </a>
  );
}
