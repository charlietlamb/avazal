import { join } from "node:path";
import { ledgerSpecOf } from "./spec";

export const DOCS_ROOT = join(import.meta.dirname, "..");

export const docsFiles = () => [
  {
    path: join(DOCS_ROOT, "ledger-reference", "openapi.json"),
    content: `${JSON.stringify(ledgerSpecOf())}\n`,
  },
];
