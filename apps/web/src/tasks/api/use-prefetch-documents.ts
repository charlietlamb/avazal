import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { documentsQuery } from "@/documents/api/documents-queries";

export function usePrefetchDocuments() {
  const client = useQueryClient();
  useEffect(() => {
    client.prefetchQuery(documentsQuery()).catch(() => undefined);
  }, [client]);
}
