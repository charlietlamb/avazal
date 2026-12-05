const WORDS = new Set(
  "thanks thank you ty thx ok okay kk cool great nice sounds good will do got it no worries np lol haha same noted ack yep yes yeah sure perfect +1".split(
    " "
  )
);
const EMOJI = /:[a-z0-9_+-]+:/gu;
const SEPARATORS = /[^\p{L}\p{N}+']+/gu;
const SPACE = /\s+/u;

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(EMOJI, " ")
    .replace(SEPARATORS, " ")
    .trim()
    .split(SPACE)
    .filter(Boolean);

export const isAcknowledgement = (text: string) => {
  const words = wordsOf(text);
  return words.length > 0 && words.every((word) => WORDS.has(word));
};
