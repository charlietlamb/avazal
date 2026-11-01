export const httpsUrl = (raw: string): URL | null => {
  if (!URL.canParse(raw)) {
    return null;
  }
  const url = new URL(raw);
  return url.protocol === "https:" && !url.username && !url.password
    ? url
    : null;
};
