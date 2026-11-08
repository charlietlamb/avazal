export const takeFirst = <A>(
  queue: A[],
  matches: (entry: A) => boolean
): A | undefined => {
  const index = queue.findIndex(matches);
  return index < 0 ? undefined : queue.splice(index, 1)[0];
};
