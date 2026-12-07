import { useQuery } from "@tanstack/react-query";
import type { Session } from "@/ledger/api/contract/workspace";
import { sessionOptions } from "@/ledger/queries/settings-queries";

const PLACEHOLDER: Session = {
  person: { id: "per_", name: "Your name" },
  role: "member",
  workspace: { id: "", logo: null, name: "Workspace" },
};

export function useSidebarSession() {
  const { data, isPlaceholderData } = useQuery({
    ...sessionOptions(),
    placeholderData: PLACEHOLDER,
  });
  return { session: data ?? PLACEHOLDER, loading: isPlaceholderData };
}
