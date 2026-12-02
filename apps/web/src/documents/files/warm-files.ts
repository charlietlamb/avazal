import type { DocumentId } from "@avazal/schema/documents/documents";
import type { QueryClient } from "@tanstack/react-query";
import {
  documentQuery,
  documentsQuery,
} from "@/documents/api/documents-queries";

export const warmFiles = (
  client: QueryClient,
  document: DocumentId | undefined
) => {
  client.prefetchQuery(documentsQuery()).catch(() => undefined);
  if (document !== undefined) {
    client.prefetchQuery(documentQuery(document)).catch(() => undefined);
  }
};
