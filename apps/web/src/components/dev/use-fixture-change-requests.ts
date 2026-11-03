import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { changeRequestAccessQuery } from "@/change-requests/change-requests-queries";

export function useFixtureChangeRequests() {
  const queryClient = useQueryClient();
  useState(() => {
    const { queryKey } = changeRequestAccessQuery;
    queryClient.setQueryDefaults(queryKey, { enabled: false });
    queryClient.setQueryData(queryKey, { available: true });
  });
}
