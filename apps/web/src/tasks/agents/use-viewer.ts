import { UserId } from "@avazal/schema/principal";
import type { ClaimPerson } from "@avazal/schema/tasks/agent-claim";
import { createContext, use } from "react";
import { useSessionUser } from "@/lib/auth/auth-session-actions";

export const ViewerContext = createContext<ClaimPerson | null>(null);

export function useViewer(): ClaimPerson | null {
  const given = use(ViewerContext);
  const user = useSessionUser();
  if (given !== null || user === null) {
    return given;
  }
  return { id: UserId.make(user.id), name: user.name };
}
