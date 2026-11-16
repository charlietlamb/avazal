const quoted = (text: string) =>
  text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

export const runPrompt = (instruction: string, quote: string) => {
  const ask = instruction.trim();
  const context = quote.trim();
  if (context === "") {
    return ask;
  }
  return ask === "" ? context : `${ask}\n\n${quoted(context)}`;
};
