import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { changeRequestAccessQuery } from "@/change-requests/change-requests-queries";
import { seedQuery } from "@/components/dev/mail/seed-query";

export function useFixtureChangeRequests() {
  const queryClient = useQueryClient();
  useState(() => {
    seedQuery(queryClient, changeRequestAccessQuery.queryKey, {
      available: true,
    });
  });
}
