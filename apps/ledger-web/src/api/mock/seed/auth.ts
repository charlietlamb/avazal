import type {
  AuthSession,
  AuthUser,
  Invitation,
  Organization,
  Passkey,
} from "@/api/contract/auth";
import { at, minutesAgo } from "@/api/mock/clock";
import { charlie } from "@/api/mock/seed/people";

const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const AVAZAL_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Avazal/0.2.28 Chrome/130.0.0.0 Electron/33.0.0 Safari/537.36";

export const seedAuthUser = (): AuthUser => ({
  id: charlie.id,
  name: charlie.name,
  email: "charlie@autumn.dev",
  image: null,
});

const session = (
  id: string,
  userAgent: string,
  updatedAt: string
): AuthSession => ({
  id,
  token: `tok_${id}`,
  userAgent,
  createdAt: at(30, "09:00"),
  updatedAt,
  expiresAt: at(-30, "09:00"),
});

export const seedSessions = (): AuthSession[] => [
  session("ses_chrome", CHROME_MAC, minutesAgo(0)),
  session("ses_iphone", SAFARI_IOS, at(2, "10:00")),
  session("ses_desktop", AVAZAL_MAC, at(5, "10:00")),
];

export const seedPasskeys = (): Passkey[] => [
  {
    id: "pk_icloud",
    name: "iCloud Keychain",
    createdAt: minutesAgo(120),
    deviceType: "multiDevice",
    backedUp: true,
  },
  {
    id: "pk_1password",
    name: "1Password",
    createdAt: at(14, "10:00"),
    deviceType: "multiDevice",
    backedUp: true,
  },
];

export const seedJoinable = (): Organization[] => [
  { id: "org_autumn", name: "Autumn", slug: "autumn", logo: null },
];

export const seedInvitations = (): Invitation[] => [
  {
    id: "inv_autumn",
    email: "charlie@autumn.dev",
    role: "member",
    status: "pending",
    organizationId: "org_autumn",
    organizationName: "Autumn",
    organizationLogo: null,
    inviterName: "Priya Raman",
    expiresAt: at(-7, "10:00"),
  },
  {
    id: "inv_hatch",
    email: "charlie@autumn.dev",
    role: "member",
    status: "pending",
    organizationId: "org_hatch",
    organizationName: "Hatch Labs",
    organizationLogo: null,
    inviterName: "Ada Moss",
    expiresAt: at(-7, "10:00"),
  },
];
