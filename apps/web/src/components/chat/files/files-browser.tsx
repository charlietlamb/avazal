import type { ExternalId } from "@avazal/schema/chat-ids";
import type { FilesPage } from "@avazal/schema/chat-surfaces";
import { SidePane } from "@avazal/ui/components/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { plural } from "@avazal/ui/lib/plural";
import { useState } from "react";
import { memberName } from "@/chat/chat-directory";
import {
  type FileFilters,
  filterFiles,
  NO_FILE_FILTERS,
} from "@/chat/file-kinds";
import { byText, type FilterOption } from "@/chat/filter-option";
import { placeholderFiles } from "@/chat/surface-placeholders";
import { setSurfacesUi, useSurfacesUi } from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FilePreviewPane } from "@/components/chat/files/file-preview-pane";
import { FilesEmpty } from "@/components/chat/files/files-empty";
import { FilesTable } from "@/components/chat/files/files-table";
import { FilesToolbar } from "@/components/chat/files/files-toolbar";
import { useFileLabels } from "@/components/chat/files/use-file-labels";
import { WithMembers } from "@/components/chat/surfaces/with-members";

function Browser({ page }: { readonly page: FilesPage | undefined }) {
  const { members, now } = useChatDirectory();
  const { selectedFile } = useSurfacesUi();
  const labelsOf = useFileLabels();
  const [filters, setFilters] = useState<FileFilters>(NO_FILE_FILTERS);
  const all = page ?? placeholderFiles(now);
  const shown = filterFiles(all.files, filters);
  const sharerIds = [
    ...new Set(all.files.flatMap((entry) => entry.sharedBy ?? [])),
  ];
  const sharers: readonly FilterOption<ExternalId | null>[] = [
    { value: null, label: "Anyone" },
    ...sharerIds
      .map((value) => ({ value, label: memberName(members, value) }))
      .toSorted((left, right) => byText(left.label, right.label)),
  ];
  const selected = all.files.find((entry) => entry.file.id === selectedFile);
  return (
    <SidePane.Layout
      pane={
        selected === undefined ? null : (
          <FilePreviewPane entry={selected} labels={labelsOf(selected)} />
        )
      }
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <FilesToolbar
          count={page === undefined ? null : plural(shown.length, "file")}
          filters={filters}
          onChange={(patch) => setFilters({ ...filters, ...patch })}
          sharers={sharers}
        />
        {page !== undefined && shown.length === 0 ? (
          <FilesEmpty filters={filters} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
            <SkeletonScope loading={page === undefined}>
              <FilesTable
                entries={shown}
                labelsOf={labelsOf}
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
    </SidePane.Layout>
  );
}

export function FilesBrowser({
  page,
}: {
  readonly page: FilesPage | undefined;
}) {
  return (
    <WithMembers members={page?.members ?? []}>
      <Browser page={page} />
    </WithMembers>
  );
}
