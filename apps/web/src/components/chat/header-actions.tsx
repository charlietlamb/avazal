import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import type { ReactNode } from "react";
import { HeaderBell } from "@/components/chat/header-bell";
import { HeaderMoreButton } from "@/components/chat/header-more-button";

const BUTTON = iconButtonVariants({ size: "xs", variant: "faint" });

export function HeaderActions({
  label,
  more,
}: {
  readonly label: string;
  readonly more?: ReactNode;
}) {
  return (
    <>
      <HeaderBell className={BUTTON} muted={false} />
      {more ?? <HeaderMoreButton className={BUTTON} label={label} />}
    </>
  );
}
