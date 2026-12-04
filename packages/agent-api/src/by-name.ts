export const byName = <A extends { readonly name: string }>(
  items: readonly A[]
) => new Map(items.map((item) => [item.name, item]));
