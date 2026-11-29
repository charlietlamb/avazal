import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { cn } from "@avazal/ui/lib/utils";
import {
  ArrowClockwiseIcon,
  DesktopIcon,
  DeviceMobileIcon,
  LockSimpleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { artifactTextQuery } from "@/viewables/artifacts/artifact-queries";
import { ArtifactToolbar } from "@/viewables/artifacts/artifact-toolbar";
import { ArtifactUnavailable } from "@/viewables/artifacts/artifact-unavailable";
import {
  ARTIFACT_PAGE_SANDBOX,
  sandboxedHtml,
} from "@/viewables/artifacts/sandboxed-html";

const VIEWPORTS = [
  { id: "desktop", icon: DesktopIcon, label: "Desktop" },
  { id: "mobile", icon: DeviceMobileIcon, label: "Mobile" },
] as const;

type Viewport = (typeof VIEWPORTS)[number]["id"];

/* Paper V1: the agent's page, sandboxed, with reload and a desktop or phone width. */
export function ArtifactPage({
  summary,
}: {
  readonly summary: SummaryOf<"Artifact">;
}) {
  const html = useQuery(artifactTextQuery(summary.id));
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [loads, setLoads] = useState(0);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ArtifactToolbar>
        <IconButton
          aria-label="Reload"
          look="header"
          onClick={() => setLoads((count) => count + 1)}
        >
          <ArrowClockwiseIcon weight="bold" />
        </IconButton>
        <span
          className="flex min-w-0 items-center gap-1.5 text-ink-faint text-xs"
          data-artifact-address=""
          title="Runs sandboxed, with no network and no access to Avazal"
        >
          <LockSimpleIcon className="size-3 shrink-0" weight="bold" />
          <span className="truncate">
            {summary.items[0]?.name ?? summary.title}
          </span>
        </span>
        <span className="flex-1" />
        <Tabs aria-label="Viewport" size="md" variant="segmented">
          {VIEWPORTS.map(({ icon: Icon, id, label }) => (
            <Tabs.Tab
              active={id === viewport}
              aria-label={label}
              className="px-1.5"
              data-viewport={id}
              key={id}
              onClick={() => setViewport(id)}
              title={label}
            >
              <Icon className="size-3.5" />
            </Tabs.Tab>
          ))}
        </Tabs>
      </ArtifactToolbar>
      <div className="flex min-h-0 flex-1 justify-center bg-alpha-4 px-2 pb-2">
        {html.isError ? (
          <ArtifactUnavailable onRetry={() => html.refetch()} />
        ) : (
          <iframe
            className={cn(
              "h-full rounded-sm bg-white ring-1 ring-border",
              viewport === "mobile" ? "w-97.5 max-w-full" : "w-full"
            )}
            data-artifact-frame={viewport}
            key={loads}
            referrerPolicy="no-referrer"
            sandbox={ARTIFACT_PAGE_SANDBOX}
            srcDoc={html.data === undefined ? "" : sandboxedHtml(html.data)}
            title={summary.title}
          />
        )}
      </div>
    </div>
  );
}
