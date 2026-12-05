import type { JoinDomain } from "@/ledger/api/contract/account";

export const joinLabel = ({ domain }: JoinDomain) =>
  domain === null
    ? "Let people with your work email join"
    : `Anyone with an ${domain} email can join`;
