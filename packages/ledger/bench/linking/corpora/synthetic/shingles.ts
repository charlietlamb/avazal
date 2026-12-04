import { SPLITS, type SyntheticSplit } from "./splits";

export const shingles = (split: SyntheticSplit) => {
  const { templates, domains } = SPLITS[split];
  const terms = domains.flatMap(({ entities, changes, scopes }) =>
    [...entities, ...changes, ...scopes].flatMap((term) => [
      ...term.tech,
      ...term.plain,
    ])
  );
  const found = new Set<string>();
  for (const text of [...Object.values(templates).flat(), ...terms]) {
    const words = text.toLowerCase().match(/[a-z0-9{}]+/g) ?? [];
    for (let at = 0; at + 5 <= words.length; at++) {
      found.add(words.slice(at, at + 5).join(" "));
    }
  }
  return found;
};
