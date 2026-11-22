import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export function useFixtureWorkspaceFeatures() {
  const queryClient = useQueryClient();
  useState(() => {
    seedQuery(queryClient, workspaceFeaturesQuery.queryKey, {
      gmail: true,
      calendar: true,
    });
  });
}
