import type { AuthSession } from "@/ledger/api/contract/auth";
import type { Sessions } from "@/ledger/features/settings/sessions/use-sessions";

const placeholder = (id: string): AuthSession => ({
  createdAt: "",
  expiresAt: "",
  id,
  token: id,
  updatedAt: "",
  userAgent: "Chrome/ Mac OS X",
});

export const SESSION_PLACEHOLDERS: Sessions = {
  currentId: "current",
  items: [
    placeholder("other-1"),
    placeholder("other-2"),
    placeholder("current"),
  ],
  revoke: () => undefined,
  revokeOthers: () => undefined,
};
