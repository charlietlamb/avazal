export interface FilterOption<Value> {
  readonly label: string;
  readonly value: Value;
}

export const byText = (left: string, right: string) =>
  left.localeCompare(right, "en", { sensitivity: "base" });
