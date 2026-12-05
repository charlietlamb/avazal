import type { AuthSession } from "@/ledger/api/contract/auth";

interface BetterAuthSession {
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly id: string;
  readonly token: string;
  readonly updatedAt: Date;
  readonly userAgent?: string | null | undefined;
}

export const toAuthSession = (session: BetterAuthSession): AuthSession => ({
  id: session.id,
  token: session.token,
  userAgent: session.userAgent ?? "",
  createdAt: session.createdAt.toISOString(),
  updatedAt: session.updatedAt.toISOString(),
  expiresAt: session.expiresAt.toISOString(),
});
