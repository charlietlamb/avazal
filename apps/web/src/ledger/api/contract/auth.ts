export interface AuthUser {
  readonly email: string;
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
}

export interface AuthSession {
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly id: string;
  readonly token: string;
  readonly updatedAt: string;
  readonly userAgent: string;
}

export interface CurrentSession {
  readonly session: AuthSession;
  readonly user: AuthUser;
}

export interface Passkey {
  readonly backedUp: boolean;
  readonly createdAt: string;
  readonly deviceType: "singleDevice" | "multiDevice";
  readonly id: string;
  readonly name: string;
}

export interface AuthStatus {
  readonly status: boolean;
}
