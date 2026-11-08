import type { FilesPage } from "@avazal/schema/chat/surfaces";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useState } from "react";
import { filterFiles, groupFiles } from "@/chat/media/file-kinds";
import { placeholderFiles } from "@/chat/surfaces/surface-placeholders";
import { setSurfacesUi, useSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { FilePreview } from "@/components/chat/files/file-preview";
import { FilesEmpty } from "@/components/chat/files/files-empty";
import { FilesTree } from "@/components/chat/files/files-tree";
import { useFileLabels } from "@/components/chat/files/use-file-labels";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { WithMembers } from "@/components/chat/surfaces/with-members";

function Browser({ page }: { readonly page: FilesPage | undefined }) {
  const { now } = useChatDirectory();
  const { selectedFile } = useSurfacesUi();
  const labelsOf = useFileLabels();
  const [query, setQuery] = useState("");
  const all = page ?? placeholderFiles(now);
  const groups = groupFiles(
    filterFiles(all.files, query, (entry) => labelsOf(entry).sharer)
  );
  const shown = groups.flatMap((group) => group.entries);
  const selected =
    shown.find((entry) => entry.file.id === selectedFile) ?? shown.at(0);
  if (page !== undefined && page.files.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <FilesEmpty query="" variant="surface" />
      </div>
    );
  }
  return (
    <SkeletonScope loading={page === undefined}>
      <div className="flex min-h-0 flex-1">
        <FilesTree
          count={page === undefined ? null : shown.length}
          groups={groups}
          onQuery={setQuery}
          onSelect={(fileId) => setSurfacesUi({ selectedFile: fileId })}
          query={query}
          selected={selected?.file.id ?? null}
        />
        {selected === undefined ? (
          <FilesEmpty query={page === undefined ? "" : query} />
        ) : (
          <FilePreview entry={selected} labels={labelsOf(selected)} />
        )}
      </div>
    </SkeletonScope>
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
