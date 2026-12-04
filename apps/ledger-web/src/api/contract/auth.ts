import type { Role } from "@/api/contract/workspace";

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

export interface Organization {
  readonly id: string;
  readonly logo: string | null;
  readonly name: string;
  readonly slug: string;
}

export interface Invitation {
  readonly email: string;
  readonly expiresAt: string;
  readonly id: string;
  readonly inviterName: string;
  readonly organizationId: string;
  readonly organizationLogo: string | null;
  readonly organizationName: string;
  readonly role: Role;
  readonly status: "pending" | "accepted" | "rejected" | "canceled";
}

export interface CreateOrganizationInput {
  readonly joinByDomain: boolean;
  readonly name: string;
  readonly slug: string;
}

export interface SocialSignIn {
  readonly redirect: boolean;
  readonly url: string;
}

export interface AuthStatus {
  readonly status: boolean;
}
