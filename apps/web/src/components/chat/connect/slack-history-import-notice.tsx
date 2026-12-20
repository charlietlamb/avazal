import { permits } from "@avazal/schema/access/org-permissions";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { slackHistoryUnavailable } from "@/chat/workspace/workspace-state";
import { organizationSettingsQuery } from "@/settings/api/settings-queries";

export function SlackHistoryImportNotice({
  className,
  connection,
}: {
  readonly className?: string;
  readonly connection: WorkspaceConnection;
}) {
  const { data } = useQuery(organizationSettingsQuery);
  const unavailable = slackHistoryUnavailable(connection);
  const manager =
    data !== undefined && permits(data.role, { chatImport: ["manage"] });
  if (manager) {
    return (
      <div className={className}>
        <Link
          className={cn(
            buttonVariants({ size: "mail", variant: "line" }),
            "h-auto min-h-7 w-full whitespace-normal py-1 text-center"
          )}
          search={{ workspace: connection.workspace.id }}
          to="/w/settings/slack-import"
        >
          {unavailable
            ? "Choose Slack history channels"
            : "Manage Slack history channels"}
        </Link>
      </div>
    );
  }
  if (!unavailable) {
    return null;
  }
  return (
    <div className={className}>
      <p className="text-ink-muted text-xs leading-4">
        No Slack history is set to import.
        {data === undefined
          ? null
          : " Ask an Avazal owner or admin to choose channels to import."}
      </p>
    </div>
  );
}
