const stopwords = new Set(
  "a an and are as at be been but by can could did do does for from had has have how i if in into is it its just let me my no not of on or our please so some than that the their them then there these they this to too up us was we were what when where which while who why will with would you your yes ok okay thanks thank also about after before again any all should just still get got make made new now one two see".split(
    " "
  )
);

const stem = (token: string) => {
  if (token.length > 5 && token.endsWith("ing")) {
    return token.slice(0, -3);
  }
  if (token.length > 4 && token.endsWith("ed")) {
    return token.slice(0, -2);
  }
  if (token.length > 4 && token.endsWith("es")) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) {
    return token.slice(0, -1);
  }
  return token;
};

const url = /https?:\/\/\S+/gu;
const separator = /[^a-z0-9]+/u;
const digits = /^\d+$/u;

export const tokens = (value: string): readonly string[] => {
  const out = new Set<string>();
  for (const raw of value.toLowerCase().replaceAll(url, " ").split(separator)) {
    if (raw.length >= 3 && !stopwords.has(raw) && !digits.test(raw)) {
      out.add(stem(raw));
    }
  }
  return [...out];
};
