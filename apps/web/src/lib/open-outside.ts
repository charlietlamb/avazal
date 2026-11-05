export const openOutside = (url: string) => {
  globalThis.open(url, "_blank", "noopener,noreferrer");
};
