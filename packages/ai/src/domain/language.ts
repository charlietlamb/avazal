const WORD = /\p{L}+/gu;

const STOPWORDS: Readonly<Record<string, readonly string[]>> = {
  English: ["the", "and", "you", "to", "is", "for", "can", "we", "this", "of"],
  Spanish: ["el", "la", "que", "de", "y", "para", "los", "por", "con", "una"],
  French: ["le", "la", "et", "les", "des", "pour", "vous", "est", "une", "que"],
  German: [
    "der",
    "die",
    "und",
    "das",
    "ist",
    "nicht",
    "sie",
    "wir",
    "mit",
    "ich",
  ],
  Portuguese: [
    "o",
    "que",
    "de",
    "e",
    "para",
    "não",
    "uma",
    "com",
    "os",
    "você",
  ],
  Italian: ["il", "che", "di", "e", "per", "non", "una", "sono", "gli", "con"],
  Dutch: ["de", "het", "en", "een", "van", "ik", "je", "niet", "voor", "dat"],
};

const MIN_HITS = 2;

const FALLBACK_LANGUAGE = "the language of the latest email";

export const detectLanguage = (text: string) => {
  const words = (text.toLowerCase().match(WORD) ?? []).slice(0, 400);
  const scored = Object.entries(STOPWORDS)
    .map(([language, stopwords]) => ({
      language,
      hits: words.filter((word) => stopwords.includes(word)).length,
    }))
    .sort((a, b) => b.hits - a.hits);
  const best = scored[0];
  return best !== undefined && best.hits >= MIN_HITS
    ? best.language
    : FALLBACK_LANGUAGE;
};
