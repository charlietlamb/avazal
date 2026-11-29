import type { RunArtifact } from "@avazal/schema/agents/runs/transcript";
import { viewablePath } from "@avazal/schema/refs/viewable";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { authClient } from "@/lib/auth/auth-client";
import { artifactMeta } from "@/viewables/artifacts/artifact-meta";
import { ViewableLink } from "@/viewables/viewable-link";
import { ViewableTile } from "@/viewables/viewable-tile";

/* Paper V5: what a run made, one row each, opening in the panel; ⌘-click opens the web link. */
export function RunArtifacts({
  artifacts,
  className,
}: {
  readonly artifacts: readonly RunArtifact[];
  readonly className?: string;
}) {
  const workspace =
    authClient.useSession().data?.session.activeOrganizationId ?? null;
  if (workspace === null || artifacts.length === 0) {
    return null;
  }
  return (
    <ul
      className={cn(
        "relative z-10 flex flex-col overflow-hidden rounded-md ring-1 ring-border ring-inset",
        className
      )}
      data-run-artifacts=""
    >
      {artifacts.map((artifact) => (
        <li
          className="not-first:shadow-[inset_0_1px_0_var(--color-border-subtle)]"
          key={artifact.id}
        >
          <ViewableLink
            className={cn(
              "flex h-9 items-center gap-2 px-2.5 outline-none hover:bg-alpha-4",
              FOCUS_RING
            )}
            data-run-artifact={artifact.kind}
            href={viewablePath(workspace, artifact.id)}
            title="Open in side panel"
          >
            <ViewableTile kind={artifact.kind} />
            <span className="min-w-0 flex-1 truncate font-medium text-ink text-label">
              {artifact.title}
            </span>
            <span className="shrink-0 text-ink-faint text-xs">
              {artifactMeta(artifact.kind, artifact.items)}
            </span>
          </ViewableLink>
        </li>
      ))}
    </ul>
  );
}
