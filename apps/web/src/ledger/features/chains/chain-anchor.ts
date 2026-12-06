import type { SourceKind } from "@/ledger/api/contract/source";

const GITHUB_KEY = /^[\w.-]+#\d+$/;
const LINEAR_KEY = /^[A-Za-z][A-Za-z0-9]*-\d+$/;

export const anchorKind = (
  key: string,
  sources: readonly SourceKind[]
): SourceKind | undefined => {
  if (GITHUB_KEY.test(key)) {
    return "github";
  }
  if (LINEAR_KEY.test(key)) {
    return "linear";
  }
  return sources[0];
};
