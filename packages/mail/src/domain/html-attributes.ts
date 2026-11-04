const META_TAG = /<meta\b[^>]*>/gi;

export const attribute = (tag: string, name: string): string | null => {
  const match = new RegExp(
    `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i"
  ).exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
};

export const metaContent = (
  html: string,
  keys: ReadonlySet<string>
): string | null => {
  for (const tag of html.match(META_TAG) ?? []) {
    const key = (
      attribute(tag, "property") ??
      attribute(tag, "name") ??
      ""
    ).toLowerCase();
    const content = attribute(tag, "content");
    if (keys.has(key) && content !== null && content !== "") {
      return content;
    }
  }
  return null;
};
