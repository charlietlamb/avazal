export const sectionNameReady = (name: string, initial: string) => {
  const trimmed = name.trim();
  return trimmed !== "" && trimmed !== initial;
};
