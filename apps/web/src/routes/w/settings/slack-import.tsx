import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { createFileRoute } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { SlackImportSection } from "@/components/settings/slack-import/slack-import-section";

const decodeWorkspace = Schema.decodeUnknownOption(ChatWorkspaceId);

export const Route = createFileRoute("/w/settings/slack-import")({
  validateSearch: (search: { readonly workspace?: unknown }) => ({
    workspace: Option.getOrUndefined(decodeWorkspace(search.workspace)),
  }),
  component: SlackImportRoute,
});

function SlackImportRoute() {
  const { workspace } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SlackImportSection
      onWorkspaceChange={(next) => {
        navigate({
          search: (previous) => ({ ...previous, workspace: next }),
        }).catch(() => undefined);
      }}
      requestedWorkspace={workspace}
    />
  );
}
