import type { FileFilter, FilesPage } from "@avazal/schema/chat-surfaces";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ReactNode } from "react";
import { placeholderFiles } from "@/chat/surface-placeholders";
import {
  type FilesLayout,
  setSurfacesUi,
  useSurfacesUi,
} from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileEntries } from "@/components/chat/files/file-entries";
import { FilePreviewPane } from "@/components/chat/files/file-preview-pane";
import { FilesEmpty } from "@/components/chat/files/files-empty";
import { useFileLabels } from "@/components/chat/files/use-file-labels";
import { WithMembers } from "@/components/chat/surfaces/with-members";

function Browser({
  filter,
  layout,
  page,
  toolbar,
}: {
  readonly filter: FileFilter;
  readonly layout: FilesLayout;
  readonly page: FilesPage | undefined;
  readonly toolbar: ReactNode;
}) {
  const { now } = useChatDirectory();
  const { selectedFile } = useSurfacesUi();
  const labelsOf = useFileLabels();
  const shown = page ?? placeholderFiles(now);
  const selected = shown.files.find((entry) => entry.file.id === selectedFile);
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {toolbar}
        {page?.files.length === 0 ? (
          <FilesEmpty filter={filter} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
            <SkeletonScope loading={page === undefined}>
              <FileEntries
                entries={shown.files}
                labelsOf={labelsOf}
                layout={layout}
                onSelect={(fileId) =>
                  setSurfacesUi({
                    selectedFile: fileId === selectedFile ? null : fileId,
                  })
                }
                selected={selectedFile}
              />
            </SkeletonScope>
          </div>
        )}
      </div>
      {selected === undefined ? null : (
        <FilePreviewPane entry={selected} labels={labelsOf(selected)} />
      )}
    </div>
  );
}

export function FilesBrowser(props: {
  readonly filter: FileFilter;
  readonly layout: FilesLayout;
  readonly page: FilesPage | undefined;
  readonly toolbar: ReactNode;
}) {
  return (
    <WithMembers members={props.page?.members ?? []}>
      <Browser {...props} />
    </WithMembers>
  );
}
