import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { filesQuery } from "@/chat/surfaces-queries";
import { useSurfacesUi } from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileFilterBar } from "@/components/chat/files/file-filter-bar";
import { FilesBrowser } from "@/components/chat/files/files-browser";
import {
  HeaderBar,
  HeaderNote,
  WORKSPACE_SOURCE,
} from "@/components/chat/header-bar";
import { SurfaceOff } from "@/components/chat/surfaces/surface-off";

export function FilesScreen() {
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  const ui = useSurfacesUi();
  const files = useQuery(
    filesQuery(backend, workspaceId, { kind: ui.filter, sort: ui.sort })
  );
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <HeaderBar source={WORKSPACE_SOURCE}>
        <span className="shrink-0 font-medium text-ink text-xs">Files</span>
        <HeaderNote>Everything shared in your channels and DMs</HeaderNote>
      </HeaderBar>
      {files.isError && files.data === undefined ? (
        <SurfaceOff
          link={null}
          reason={rejectionReason(files.error) ?? "Try again in a moment."}
          title="Files aren't available here"
          to={"workspace"}
        />
      ) : (
        <FilesBrowser
          filter={ui.filter}
          layout={ui.layout}
          page={files.data}
          toolbar={
            <FileFilterBar
              filter={ui.filter}
              layout={ui.layout}
              sort={ui.sort}
            />
          }
        />
      )}
    </section>
  );
}
