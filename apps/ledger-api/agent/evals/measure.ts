export const measure = (texts: readonly string[]) => ({
  messages: texts.length,
  chars: texts.reduce((total, text) => total + text.length, 0),
  lines: texts.reduce((total, text) => total + text.split("\n").length, 0),
});

export const countBy = <A>(items: readonly A[], keep: (item: A) => boolean) =>
  items.filter(keep).length;
