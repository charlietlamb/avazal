import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { AccountPort } from "@/ledger/api/contract/account";

export const AccountContext = createContext<AccountPort | null>(null);

export function useAccount(): AccountPort {
  const account = use(AccountContext);
  if (account === null) {
    throw new MissingProvider({
      provider: "AccountContext",
      message: "useAccount needs an AccountContext provider",
    });
  }
  return account;
}
