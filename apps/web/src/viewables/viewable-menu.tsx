import { artifactItemPath } from "@avazal/schema/api/agents/artifacts";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { openExternal } from "@/components/agents/run-menu";
import { desktop } from "@/lib/desktop/desktop";
import { openInBrowser } from "@/lib/desktop/web-link";
import { downloadFrom } from "@/viewables/artifacts/download";
import type { Viewable } from "@/viewables/viewables";

function SourceItem({ viewable }: { readonly viewable: Viewable }) {
  const navigate = useNavigate();
  const { summary } = viewable;
  if (summary._tag !== "Artifact") {
    return (
      <DropdownMenuItem onClick={() => openExternal(summary.url)}>
        Open in Slack
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuItem
      onClick={() =>
        navigate({ to: "/w/agents", search: { run: summary.runId } }).catch(
          () => undefined
        )
      }
    >
      Open run
    </DropdownMenuItem>
  );
}

export function ViewableMenu({
  children,
  viewable,
}: {
  readonly children?: ReactNode;
  readonly viewable: Viewable;
}) {
  const { summary } = viewable;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton aria-label="More actions" look="header" title="More">
            <DotsThreeIcon aria-hidden="true" />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="min-w-44">
        {desktop === null ? null : (
          <DropdownMenuItem
            data-open-in-browser=""
            onClick={() => openInBrowser(viewable.href)}
          >
            Open in browser
          </DropdownMenuItem>
        )}
        <SourceItem viewable={viewable} />
        {summary._tag === "Artifact" && summary.items.length === 1 ? (
          <DropdownMenuItem
            onClick={() => downloadFrom(artifactItemPath(summary.id, 0, true))}
          >
            Download
          </DropdownMenuItem>
        ) : null}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
