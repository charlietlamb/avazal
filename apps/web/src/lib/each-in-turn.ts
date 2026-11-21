export const eachInTurn = async <A>(
  items: readonly A[],
  run: (item: A) => Promise<unknown>
) => {
  for (const item of items) {
    await run(item).catch(() => undefined);
  }
};
