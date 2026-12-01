import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { openInBrowser } from "@/lib/desktop/web-link";
import {
  type CopyItem,
  CopyMenu,
  copyLinkItem,
} from "@/viewables/share/copy-menu";
import { ViewableShare } from "@/viewables/share/viewable-share";
import { useViewableOpener } from "@/viewables/viewable-framed";
import { ViewableMenu } from "@/viewables/viewable-menu";
import type { Viewable } from "@/viewables/viewables";

const NO_COPIES: readonly CopyItem[] = [];

export function OpenOnWeb({ viewable }: { readonly viewable: Viewable }) {
  return desktop === null ? (
    <a
      aria-label="Open in new tab"
      className={ICON_BUTTON_LOOKS.header}
      href={viewable.href}
      rel="noreferrer"
      target="_blank"
      title="Open in new tab"
    >
      <ArrowSquareOutIcon aria-hidden="true" />
    </a>
  ) : (
    <IconButton
      aria-label="Open in browser"
      look="header"
      onClick={() => openInBrowser(viewable.href)}
      title="Open in browser"
    >
      <ArrowSquareOutIcon aria-hidden="true" />
    </IconButton>
  );
}

export function ViewableActions({
  copies = NO_COPIES,
  menu = null,
  viewable,
  workspaceName,
}: {
  readonly copies?: readonly CopyItem[];
  readonly menu?: ReactNode;
  readonly viewable: Viewable;
  readonly workspaceName: string | null;
}) {
  const opener = useViewableOpener();
  return (
    <>
      <CopyMenu items={[copyLinkItem(viewable.href), ...copies]} />
      <ViewableShare viewable={viewable} workspaceName={workspaceName} />
      {opener ?? <OpenOnWeb viewable={viewable} />}
      <ViewableMenu viewable={viewable}>{menu}</ViewableMenu>
    </>
  );
}
