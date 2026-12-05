import type { Role } from "@/ledger/api/contract/workspace";

export const ROLE_OPTIONS: readonly { label: string; value: Role }[] = [
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin" },
  { value: "member", label: "Member" },
];
