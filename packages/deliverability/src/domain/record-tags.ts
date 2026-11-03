const TAG_SEPARATOR = /;\s*/;

export const parseTags = (record: string) =>
  new Map(
    record
      .split(TAG_SEPARATOR)
      .map((pair) => pair.trim())
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf("=");
        return at === -1
          ? ([pair.toLowerCase(), ""] as const)
          : ([
              pair.slice(0, at).trim().toLowerCase(),
              pair.slice(at + 1).trim(),
            ] as const);
      })
  );
