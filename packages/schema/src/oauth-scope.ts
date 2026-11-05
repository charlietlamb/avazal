const SCOPE_SEPARATOR = /[\s,]+/;

export const scopeList = (scope: string | null | undefined): string[] =>
  (scope ?? "").split(SCOPE_SEPARATOR).filter((entry) => entry.length > 0);

export const scopeSet = (
  scope: string | null | undefined
): ReadonlySet<string> => new Set(scopeList(scope));
