import { createFileRoute } from "@tanstack/react-router";
import {
  documentQuery,
  documentsQuery,
} from "@/documents/api/documents-queries";
import { FilesPage } from "@/documents/files/files-page";
import { validateFilesSearch } from "@/documents/files/files-search";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { queryClient } from "@/query-client";

const warmDocuments = async () => {
  const nodes = await queryClient.fetchQuery(documentsQuery());
  await Promise.all(
    nodes
      .filter((node) => node.kind === "file")
      .map((node) => queryClient.prefetchQuery(documentQuery(node.id)))
  );
};

export const Route = createFileRoute("/_authed/files")({
  ssr: false,
  validateSearch: validateFilesSearch,
  loader: async ({ cause, context }) => {
    if (context.session === "signedIn" && cause !== "stay") {
      await deviceCacheReady();
      warmDocuments().catch(() => undefined);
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
