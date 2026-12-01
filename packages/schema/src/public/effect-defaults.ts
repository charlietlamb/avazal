export const EFFECT_DEFAULT =
  /^an? (string|template literal|number|integer|boolean|non empty string|string that will be trimmed|string with no leading or trailing whitespace|(string|object) to be decoded into an? .+)$/;

const withoutDefaults = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(withoutDefaults);
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, child]) =>
      key === "description" &&
      typeof child === "string" &&
      EFFECT_DEFAULT.test(child)
        ? []
        : [[key, withoutDefaults(child)]]
    )
  );
};

export const withoutEffectDefaults = (spec: Record<string, unknown>) =>
  withoutDefaults(spec) as Record<string, unknown>;
