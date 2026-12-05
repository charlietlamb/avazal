export interface FormattedJson {
  readonly code: string;
  readonly language: "json" | null;
}

const stringify = (value: unknown): string | undefined => {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return;
  }
};

const parsed = (text: string): FormattedJson | undefined => {
  try {
    const code = stringify(JSON.parse(text));
    return code === undefined ? undefined : { code, language: "json" };
  } catch {
    return;
  }
};

export const formatJson = (value: unknown): FormattedJson => {
  if (typeof value === "string") {
    return parsed(value) ?? { code: value, language: null };
  }
  const code = stringify(value);
  return code === undefined
    ? { code: String(value), language: null }
    : { code, language: "json" };
};
