import type { Database } from "@avazal/db/client";

export type Db = typeof Database.Service;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
