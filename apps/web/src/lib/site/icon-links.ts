const version = `?v=${import.meta.env.VITE_ICON_VERSION}`;

export const ICON_LINKS = [
  { rel: "icon", href: `/favicon.ico${version}`, sizes: "32x32" },
  { rel: "icon", type: "image/svg+xml", href: `/favicon.svg${version}` },
  { rel: "apple-touch-icon", href: `/apple-touch-icon.png${version}` },
];
