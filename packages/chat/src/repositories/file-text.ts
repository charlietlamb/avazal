import { termsMatch } from "@avazal/crypto/blind-sql";
import { normalise } from "@avazal/crypto/normalise";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import {
  isBlankQuery,
  matchesQuery,
  parseSearchQuery,
  type SearchQuery,
} from "@avazal/crypto/search-query";
import { chatFile } from "@avazal/db/schema";
import type { FileRow } from "./rows";
import { fileCells, workspaceRowId } from "./sealed-rows";

export const fileTextQuery = (text: string): SearchQuery | null => {
  const parsed = parseSearchQuery(text);
  if (isBlankQuery(parsed)) {
    return null;
  }
  return {
    ...parsed,
    words: [],
    prefixes: [...new Set([...parsed.prefixes, ...parsed.words])],
  };
};

export const fileMatch = (keys: ScopeKeys, query: SearchQuery) =>
  termsMatch(keys, chatFile.searchTerms, query);

export const matchesFile = (
  keys: ScopeKeys,
  row: FileRow,
  query: SearchQuery
) => {
  const { name, title } = fileCells.openSome(keys, workspaceRowId(row), {
    name: row.name,
    title: row.title,
  });
  return matchesQuery(normalise(`${name}\n${title ?? ""}`), query);
};
