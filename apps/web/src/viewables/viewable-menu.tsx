import { artifactItemPath } from "@avazal/schema/agents/runs/artifacts-api";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { openExternal } from "@/components/agents/run-menu";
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
        navigate({ to: "/agents", search: { run: summary.runId } }).catch(
          () => undefined
        )
      }
    >
      Open run
    </DropdownMenuItem>
  );
}

/* Paper V1: the header's overflow, for what the row of icons leaves out. */
export function ViewableMenu({ viewable }: { readonly viewable: Viewable }) {
  const { summary } = viewable;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton aria-label="More actions" look="header">
            <DotsThreeIcon weight="bold" />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="min-w-44">
        <SourceItem viewable={viewable} />
        {summary._tag === "Artifact" && summary.items.length === 1 ? (
          <DropdownMenuItem
            onClick={() => downloadFrom(artifactItemPath(summary.id, 0, true))}
          >
            Download
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
