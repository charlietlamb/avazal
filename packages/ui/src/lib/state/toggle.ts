export const toggle = (list: readonly string[], id: string) =>
  list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
