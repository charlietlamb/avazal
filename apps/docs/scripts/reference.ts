import { join } from "node:path";
import { ledgerSpecOf } from "./spec";

export const DOCS_ROOT = join(import.meta.dirname, "..");

export const docsFiles = () => {
  return [
    {
      path: join(DOCS_ROOT, "api-reference", "openapi.json"),
      content: `${JSON.stringify(ledgerSpecOf())}\n`,
    },
  ];
};
