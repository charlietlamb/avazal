const stopWords = new Set([
  "this",
  "that",
  "with",
  "from",
  "about",
  "have",
  "they",
  "there",
  "would",
  "will",
  "before",
  "after",
  "https",
  "github",
  "title",
  "review",
]);

export const blindWords = (text: string) =>
  new Set(
    (text.toLocaleLowerCase("en-US").match(/[\p{L}\p{N}-]{4,}/gu) ?? []).filter(
      (word) => !stopWords.has(word)
    )
  );
