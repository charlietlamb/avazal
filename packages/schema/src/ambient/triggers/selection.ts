import { Array as Arr, Schema } from "effect";

export const MAX_SELECTED = 50;

export const AnySelected = Schema.TaggedStruct("Any", {});

export const Selection = <A extends string, I extends string>(
  item: Schema.Schema<A, I>
) =>
  Schema.Union(
    AnySelected,
    Schema.TaggedStruct("Only", {
      values: Schema.NonEmptyArray(item).pipe(
        Schema.maxItems(MAX_SELECTED),
        Schema.filter(
          (values) =>
            Arr.dedupe(values).length === values.length ||
            "Each pick appears once."
        )
      ),
    })
  );

export type Selection<A> =
  | { readonly _tag: "Any" }
  | { readonly _tag: "Only"; readonly values: readonly [A, ...A[]] };

export const ANY: Selection<never> = { _tag: "Any" };

export const selects = <A>(selection: Selection<A>, value: A) =>
  selection._tag === "Any" || selection.values.includes(value);

export const selectsSome = <A>(selection: Selection<A>, values: readonly A[]) =>
  selection._tag === "Any" || values.some((value) => selects(selection, value));

export const selectsOnly = <A>(selection: Selection<A>, value: A) =>
  selection._tag === "Only" && selection.values.includes(value);

export const toggle = <A>(selection: Selection<A>, value: A): Selection<A> => {
  if (selection._tag === "Any") {
    return { _tag: "Only", values: [value] };
  }
  const rest = selection.values.filter((picked) => picked !== value);
  if (rest.length === selection.values.length) {
    return { _tag: "Only", values: [...selection.values, value] };
  }
  return Arr.isNonEmptyReadonlyArray(rest)
    ? { _tag: "Only", values: rest }
    : ANY;
};

export const picked = <A>(selection: Selection<A>): readonly A[] =>
  selection._tag === "Any" ? [] : selection.values;
