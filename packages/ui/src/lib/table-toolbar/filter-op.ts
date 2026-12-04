export type FilterOp =
  | { readonly _tag: "Is"; readonly values: readonly string[] }
  | { readonly _tag: "IsNot"; readonly values: readonly string[] }
  | { readonly _tag: "Contains"; readonly text: string }
  | { readonly _tag: "Empty" }
  | { readonly _tag: "NotEmpty" }
  | { readonly _tag: "Before"; readonly date: string }
  | { readonly _tag: "After"; readonly date: string };

export type FilterOpTag = FilterOp["_tag"];
