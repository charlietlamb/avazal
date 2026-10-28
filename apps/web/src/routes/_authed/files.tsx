import { createFileRoute } from "@tanstack/react-router";
import { FilesPage } from "@/documents/files-page";
import { validateFilesSearch } from "@/documents/files-search";

export const Route = createFileRoute("/_authed/files")({
  ssr: false,
  validateSearch: validateFilesSearch,
  component: FilesRoute,
});
function FilesRoute() {
  const { document } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FilesPage
      id={document ?? null}
      onSelect={(id) => navigate({ search: { document: id ?? undefined } })}
    />
  );
}
