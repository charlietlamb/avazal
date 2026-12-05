import { join } from "node:path";
import { ledgerSpecOf } from "./spec";

export const DOCS_ROOT = join(import.meta.dirname, "..");

export const docsFiles = () => {
  const content = `${JSON.stringify(ledgerSpecOf())}\n`;
  return ["ledger-reference", "api-reference"].map((directory) => ({
    path: join(DOCS_ROOT, directory, "openapi.json"),
    content,
  }));
};
