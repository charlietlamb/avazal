import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { refreshMail } from "@/mail/data/mail-queries";

export const refreshWithMail = (queryClient: QueryClient, queryKey: QueryKey) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey }),
    refreshMail(queryClient),
  ]);
