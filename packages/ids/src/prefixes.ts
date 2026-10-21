const ID_PREFIXES = [
  "usr",
  "org",
  "mem",
  "macc",
  "mthr",
  "mmsg",
  "mdrf",
  "mcmp",
  "mmid",
  "mout",
  "att",
  "slbl",
  "cnt",
  "ccal",
  "cevt",
  "hold",
  "sandbox_msg",
  "sandbox_thr",
] as const;

export type IdPrefix = (typeof ID_PREFIXES)[number];
