import { tokens } from "../../../../src/links/text-tokens";

export const rank = (rows: Iterable<readonly [string, number]>) =>
  [...rows]
    .filter(([, score]) => score > 0)
    .sort(([left, a], [right, b]) => b - a || left.localeCompare(right))
    .map(([subject]) => subject);

export const bm25 = (query: string, docs: ReadonlyMap<string, string>) => {
  const terms = tokens(query);
  const rows = [...docs].map(([subject, text]) => {
    const words = text.match(/[a-z0-9]+/giu) ?? [];
    const frequencies = new Map<string, number>();
    for (const word of words) {
      for (const term of tokens(word)) {
        frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
      }
    }
    return { subject, frequencies, length: words.length };
  });
  if (rows.length === 0) {
    return [];
  }
  const avg = rows.reduce((sum, row) => sum + row.length, 0) / rows.length || 1;
  const idf = terms.map((term) => {
    const df = rows.filter(({ frequencies }) => frequencies.has(term)).length;
    return Math.log1p((rows.length - df + 0.5) / (df + 0.5));
  });
  const saturation = 1.2;
  const normalization = 0.75;
  return rank(
    rows.map(({ subject, frequencies, length }) => {
      const norm =
        saturation * (1 - normalization + (normalization * length) / avg);
      const score = terms.reduce((sum, term, i) => {
        const count = frequencies.get(term) ?? 0;
        return (
          sum + ((idf[i] ?? 0) * (count * (saturation + 1))) / (count + norm)
        );
      }, 0);
      return [subject, score] as const;
    })
  );
};

export const rrf = (
  constant: number,
  lists: readonly (readonly string[])[]
) => {
  const scores = new Map<string, number>();
  for (const list of lists) {
    [...new Set(list)].forEach((subject, index) => {
      scores.set(
        subject,
        (scores.get(subject) ?? 0) + 1 / (constant + index + 1)
      );
    });
  }
  return rank(scores);
};
