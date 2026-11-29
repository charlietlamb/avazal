const TITLE_LENGTH = 80;

export const titleFrom = (prompt: string) => {
  const line = prompt.split("\n").find((text) => text.trim() !== "") ?? prompt;
  const chars = Array.from(line.trim());
  return chars.length > TITLE_LENGTH
    ? `${chars.slice(0, TITLE_LENGTH - 1).join("")}…`
    : chars.join("");
};
