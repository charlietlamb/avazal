const NOT_SLUG = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;
const SLUG_SUFFIX_LENGTH = 6;

export const workspaceSlug = (
  name: string,
  suffix = crypto.randomUUID().slice(0, SLUG_SUFFIX_LENGTH)
) => {
  const base = name
    .toLowerCase()
    .replace(NOT_SLUG, "-")
    .replace(EDGE_DASHES, "")
    .slice(0, 40);
  return base ? `${base}-${suffix}` : suffix;
};
