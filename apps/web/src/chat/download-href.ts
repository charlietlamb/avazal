export const downloadHref = (href: string) =>
  `${href}${href.includes("?") ? "&" : "?"}download=1`;
