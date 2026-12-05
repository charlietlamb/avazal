const WORDS = new Set(
  "thanks thank you ty thx ok okay kk cool great nice sounds good will do got it no worries np lol haha same noted ack yep yes yeah sure perfect +1".split(
    " "
  )
);

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/:[a-z0-9_+-]+:/gu, " ")
    .replace(/[^\p{L}\p{N}+']+/gu, " ")
    .trim()
    .split(/\s+/u)
    .filter(Boolean);

export const isAcknowledgement = (text: string) => {
  const words = wordsOf(text);
  return words.length > 0 && words.every((word) => WORDS.has(word));
};
