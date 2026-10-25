interface Needle {
  readonly caseSensitive: boolean;
  readonly form: string;
  readonly value: string;
}

const base64Forms = (bytes: Buffer): readonly string[] =>
  [0, 1, 2].flatMap((offset) => {
    const encoded = Buffer.concat([Buffer.alloc(offset), bytes]).toString(
      "base64"
    );
    const skip = Math.ceil((offset * 4) / 3);
    const stable = encoded.slice(
      skip,
      skip + Math.floor((bytes.length * 4) / 3) - 1
    );
    return [stable, stable.replaceAll("+", "-").replaceAll("/", "_")];
  });

export const canaryNeedles = (prefix: string): readonly Needle[] => {
  const bytes = Buffer.from(prefix, "utf8");
  return [
    { form: "text", value: prefix.toLowerCase(), caseSensitive: false },
    { form: "hex", value: bytes.toString("hex"), caseSensitive: false },
    ...[...new Set(base64Forms(bytes))].map((value) => ({
      form: "base64",
      value,
      caseSensitive: true,
    })),
  ];
};

export const formsIn = (needles: readonly Needle[], text: string) => {
  const lower = text.toLowerCase();
  return [
    ...new Set(
      needles
        .filter(({ value, caseSensitive }) =>
          (caseSensitive ? text : lower).includes(value)
        )
        .map(({ form }) => form)
    ),
  ];
};

export interface DumpHit {
  readonly column: string;
  readonly forms: readonly string[];
  readonly table: string;
}

export interface DumpScan {
  readonly hits: readonly DumpHit[];
  readonly rows: ReadonlyMap<string, number>;
}

const COPY = /^COPY public\.("?)([^\s"(]+)\1 \(([^)]*)\) FROM stdin;$/;
const UNQUOTE = /^"|"$/g;

export const scanDump = (
  dump: string,
  needles: readonly Needle[]
): DumpScan => {
  const hits: DumpHit[] = [];
  const rows = new Map<string, number>();
  let table: string | null = null;
  let columns: readonly string[] = [];
  for (const line of dump.split("\n")) {
    const copy = COPY.exec(line);
    if (copy !== null) {
      table = copy[2] ?? "";
      columns = (copy[3] ?? "")
        .split(", ")
        .map((column) => column.replace(UNQUOTE, ""));
      rows.set(table, 0);
      continue;
    }
    if (line === "\\.") {
      table = null;
      continue;
    }
    if (table === null) {
      const forms = formsIn(needles, line);
      if (forms.length > 0) {
        hits.push({
          table: "(outside COPY)",
          column: line.slice(0, 80),
          forms,
        });
      }
      continue;
    }
    rows.set(table, (rows.get(table) ?? 0) + 1);
    const cells = line.split("\t");
    for (const [index, cell] of cells.entries()) {
      const forms = formsIn(needles, cell);
      if (forms.length > 0) {
        hits.push({ table, column: columns[index] ?? `#${index}`, forms });
      }
    }
  }
  return { hits, rows };
};

export const classify = (
  hits: readonly DumpHit[],
  allowList: ReadonlyMap<string, string>
) => {
  const place = ({ table, column }: DumpHit) => `${table}.${column}`;
  const isAllowed = (hit: DumpHit) =>
    allowList.has(hit.table) || allowList.has(place(hit));
  const distinct = (list: readonly DumpHit[]) =>
    [...new Set(list.map(place))].sort();
  return {
    allowed: distinct(hits.filter(isAllowed)),
    leaks: distinct(hits.filter((hit) => !isAllowed(hit))),
  };
};
