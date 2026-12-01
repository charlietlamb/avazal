import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { ICON_BUTTON_LOOKS } from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { openInBrowser } from "@/lib/desktop/web-link";
import { useCopyLink } from "@/viewables/share/use-copy-link";
import { ViewableShare } from "@/viewables/share/viewable-share";
import { ViewableMenu } from "@/viewables/viewable-menu";
import type { Viewable } from "@/viewables/viewables";

function CopyLink({ viewable }: { readonly viewable: Viewable }) {
  const { CopyIcon, copied, copyLink } = useCopyLink();
  return (
    <IconButton
      aria-label={copied ? "Link copied" : "Copy link"}
      className="ml-1"
      look="header"
      onClick={() => copyLink(viewable.href)}
    >
      <CopyIcon weight="bold" />
    </IconButton>
  );
}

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
      <ArrowSquareOutIcon weight="bold" />
    </a>
  ) : (
    <IconButton
      aria-label="Open in browser"
      look="header"
      onClick={() => openInBrowser(viewable.href)}
      title="Open in browser"
    >
      <ArrowSquareOutIcon weight="bold" />
    </IconButton>
  );
}

export function ViewableActions({
  menu = null,
  opener,
  viewable,
  workspaceName,
}: {
  readonly menu?: ReactNode;
  readonly opener?: ReactNode;
  readonly viewable: Viewable;
  readonly workspaceName: string | null;
}) {
  const [sharing, setSharing] = useState(false);
  return (
    <>
      <ViewableShare
        onOpenChange={setSharing}
        open={sharing}
        viewable={viewable}
        workspaceName={workspaceName}
      />
      <CopyLink viewable={viewable} />
      {opener ?? <OpenOnWeb viewable={viewable} />}
      <ViewableMenu onShare={() => setSharing(true)} viewable={viewable}>
        {menu}
      </ViewableMenu>
    </>
  );
}
