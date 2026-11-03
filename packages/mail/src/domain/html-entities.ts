const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  zwnj: "‌",
  zwj: "‍",
  shy: "­",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  sbquo: "‚",
  ldquo: "“",
  rdquo: "”",
  bdquo: "„",
  laquo: "«",
  raquo: "»",
  bull: "•",
  middot: "·",
  times: "×",
  divide: "÷",
  deg: "°",
  plusmn: "±",
  para: "¶",
  sect: "§",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  larr: "←",
  rarr: "→",
  uarr: "↑",
  darr: "↓",
  hearts: "♥",
  check: "✓",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
};

const LATIN1_NAMES =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const LATIN1_START = 0xa0;
const TYPOGRAPHIC: Readonly<Record<string, number>> = {
  OElig: 0x1_52,
  oelig: 0x1_53,
  Scaron: 0x1_60,
  scaron: 0x1_61,
  Yuml: 0x1_78,
  fnof: 0x1_92,
  circ: 0x2_c6,
  tilde: 0x2_dc,
  dagger: 0x20_20,
  Dagger: 0x20_21,
  permil: 0x20_30,
  prime: 0x20_32,
  Prime: 0x20_33,
  lsaquo: 0x20_39,
  rsaquo: 0x20_3a,
  minus: 0x22_12,
  infin: 0x22_1e,
  ne: 0x22_60,
  le: 0x22_64,
  ge: 0x22_65,
  asymp: 0x22_48,
};

const ENTITIES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    LATIN1_NAMES.split(" ").map((name, index) => [
      name,
      String.fromCodePoint(LATIN1_START + index),
    ])
  ),
  ...Object.fromEntries(
    Object.entries(TYPOGRAPHIC).map(([name, code]) => [
      name,
      String.fromCodePoint(code),
    ])
  ),
  ...NAMED,
};

const ENTITY = /&(#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi;
const MAX_CODE_POINT = 0x10_ff_ff;
const C1_START = 0x80;
const C1_END = 0x9f;
const WINDOWS_1252 = new TextDecoder("windows-1252");

const numeric = (body: string) => {
  const hex = body[1] === "x" || body[1] === "X";
  const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
  if (code >= C1_START && code <= C1_END) {
    return WINDOWS_1252.decode(Uint8Array.of(code));
  }
  return code > 0 && code <= MAX_CODE_POINT
    ? String.fromCodePoint(code)
    : undefined;
};

export const decodeEntities = (text: string) =>
  text.replace(
    ENTITY,
    (entity, body: string) =>
      (body.startsWith("#")
        ? numeric(body)
        : (ENTITIES[body] ?? NAMED[body.toLowerCase()])) ?? entity
  );
