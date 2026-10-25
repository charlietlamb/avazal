export interface FilterOption<Value> {
  readonly label: string;
  readonly value: Value;
}

export const byText = (left: string, right: string) =>
  left.localeCompare(right, "en", { sensitivity: "base" });

export const includesText = (
  needle: string,
  ...haystack: readonly (string | null)[]
) => {
  const query = needle.trim().toLowerCase();
  return (
    query === "" ||
    haystack.some((value) => value?.toLowerCase().includes(query) ?? false)
  );
};
