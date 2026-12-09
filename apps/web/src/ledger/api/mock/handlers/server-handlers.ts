import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import { readFixture } from "@/ledger/api/mock/fixture";
import type { HandlersOf } from "@/ledger/api/mock/handler";
import { connectionHandlers } from "@/ledger/api/mock/handlers/connection-handlers";
import { inboxHandlers } from "@/ledger/api/mock/handlers/inbox-handlers";
import { keyHandlers } from "@/ledger/api/mock/handlers/key-handlers";
import { logHandlers } from "@/ledger/api/mock/handlers/log-handlers";
import { peopleServerHandlers } from "@/ledger/api/mock/handlers/people-handlers";
import { sourceHandlers } from "@/ledger/api/mock/handlers/source-handlers";
import { triggerHandlers } from "@/ledger/api/mock/handlers/trigger-handlers";
import { workHandlers } from "@/ledger/api/mock/handlers/work-handlers";

export const serverHandlers: HandlersOf<DashboardOperations> = {
  ...logHandlers,
  ...peopleServerHandlers,
  ...inboxHandlers,
  ...workHandlers,
  ...sourceHandlers,
  ...connectionHandlers,
  ...keyHandlers,
  ...triggerHandlers,
  "links.decide": (_store, input) => ({
    ...input,
    outcome: { _tag: "skipped" },
  }),
  "members.list": (store) => ({ items: store.members }),
  "settings.get": (store) => ({
    id: store.workspace.id,
    name: store.workspace.name,
    logo: store.workspace.logo ?? undefined,
    role: readFixture().member ? "member" : store.viewer.role,
    person: store.viewer.person.id,
  }),
};
