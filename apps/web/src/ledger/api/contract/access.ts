import type { ServerOutput } from "@/ledger/api/contract/server-operations";

export type ApiKey = ServerOutput<"keys.list">["items"][number];

export type ConnectedApp = ServerOutput<"apps.list">["items"][number];
