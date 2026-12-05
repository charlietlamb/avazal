import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { HandlersOf } from "@/ledger/api/mock/handler";

export const serverHandlers: HandlersOf<DashboardOperations> = {
  "members.list": (store) => ({ items: store.members }),
};
