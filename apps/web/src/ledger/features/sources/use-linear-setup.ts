import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { linearStatusOptions } from "@/ledger/queries/linear-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function useLinearSetup() {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const linear = useQuery(linearStatusOptions());
  const manager = session.role !== "member";
  return {
    available: manager && linear.data?.configured === true,
    connections: linear.data?.connections ?? [],
    manager,
  };
}
