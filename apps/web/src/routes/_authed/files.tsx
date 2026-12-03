import { createFileRoute } from "@tanstack/react-router";
import { FilesPage } from "@/documents/files/files-page";
import { validateFilesSearch } from "@/documents/files/files-search";
import { warmFiles } from "@/documents/files/warm-files";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_authed/files")({
  validateSearch: validateFilesSearch,
  loaderDeps: ({ search }) => ({ document: search.document }),
  ssr: false,
  loader: async ({ cause, context, deps }) => {
    if (context.session === "signedIn" && cause !== "stay") {
      await deviceCacheReady();
      warmFiles(queryClient, deps.document);
    }
  },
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
