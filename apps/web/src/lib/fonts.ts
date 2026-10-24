import geistLatinExt from "@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2?url";
import geistLatin from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import monoLatinExt from "@fontsource-variable/geist-mono/files/geist-mono-latin-ext-wght-normal.woff2?url";
import monoLatin from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import interLatinExt from "@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url";
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";

const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

interface Face {
  readonly family: string;
  readonly range: string;
  readonly url: string;
}

const FACES: readonly Face[] = [
  { family: "Geist Variable", url: geistLatin, range: LATIN },
  { family: "Geist Variable", url: geistLatinExt, range: LATIN_EXT },
  { family: "Geist Mono Variable", url: monoLatin, range: LATIN },
  { family: "Geist Mono Variable", url: monoLatinExt, range: LATIN_EXT },
  { family: "Inter Variable", url: interLatin, range: LATIN },
  { family: "Inter Variable", url: interLatinExt, range: LATIN_EXT },
];

const fontFace = ({ family, url, range }: Face) =>
  `@font-face{font-family:"${family}";font-style:normal;font-display:optional;font-weight:100 900;src:url(${url}) format("woff2-variations");unicode-range:${range}}`;

export const FONT_FACES = FACES.map(fontFace).join("\n");

const preload = (href: string) => ({
  rel: "preload",
  href,
  as: "font",
  type: "font/woff2",
  crossOrigin: "anonymous" as const,
});

export const FONT_PRELOADS = [geistLatin, monoLatin].map(preload);

export const DISPLAY_FONT_PRELOAD = preload(interLatin);
