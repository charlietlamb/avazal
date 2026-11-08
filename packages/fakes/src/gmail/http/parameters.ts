const PARAMETER = /;\s*([^=\s;]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]*)/g;
const ESCAPED = /\\(.)/g;
const SECTION = /^filename\*(\d+)(\*?)$/;
const EXTENDED_PREFIX = /^([^']*)'[^']*'(.*)$/;

const unquote = (value: string) =>
  value.startsWith('"')
    ? value.slice(1, -1).replace(ESCAPED, "$1")
    : value.trim();

const parameters = (header: string) =>
  new Map(
    [...header.matchAll(PARAMETER)].map(
      ([, name = "", value = ""]) =>
        [name.toLowerCase(), unquote(value)] as const
    )
  );

const withoutCharset = (value: string) =>
  value.match(EXTENDED_PREFIX)?.[2] ?? value;

const continued = (found: ReadonlyMap<string, string>) => {
  const sections = [...found.entries()]
    .flatMap(([name, value]) => {
      const match = name.match(SECTION);
      return match === null
        ? []
        : [
            {
              index: Number(match[1]),
              extended: match[2] === "*",
              value,
            },
          ];
    })
    .sort((left, right) => left.index - right.index);
  if (sections.length === 0) {
    return;
  }
  return decodeURIComponent(
    sections
      .map(({ index, extended, value }) => {
        if (!extended) {
          return encodeURIComponent(value);
        }
        return index === 0 ? withoutCharset(value) : value;
      })
      .join("")
  );
};

export const filenameOf = (disposition: string, contentType: string) => {
  const found = parameters(disposition);
  const extended = found.get("filename*");
  if (extended !== undefined) {
    return decodeURIComponent(withoutCharset(extended));
  }
  return (
    continued(found) ??
    found.get("filename") ??
    parameters(contentType).get("name") ??
    ""
  );
};
