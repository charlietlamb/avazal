interface Waiter<Output> {
  readonly reject: (error: unknown) => void;
  readonly resolve: (output: Output) => void;
}

interface Entry<Input, Output> {
  readonly input: Input;
  readonly waiters: Waiter<Output>[];
}

export const keyedBatcher = <Input, Output>(
  limit: number,
  run: (inputs: readonly Input[]) => Promise<readonly Output[]>,
  concurrency = 1
) => {
  const queue = new Map<string, Entry<Input, Output>>();
  let active = 0;
  let scheduled = false;

  const settle = async (chunk: readonly Entry<Input, Output>[]) => {
    try {
      const outputs = await run(chunk.map(({ input }) => input));
      chunk.forEach(({ waiters }, index) => {
        for (const waiter of waiters) {
          waiter.resolve(outputs[index] as Output);
        }
      });
    } catch (error) {
      for (const waiter of chunk.flatMap(({ waiters }) => waiters)) {
        waiter.reject(error);
      }
    }
  };

  const flush = () => {
    scheduled = false;
    while (active < concurrency && queue.size !== 0) {
      const chunk: Entry<Input, Output>[] = [];
      for (const [key, entry] of queue) {
        queue.delete(key);
        chunk.push(entry);
        if (chunk.length === limit) {
          break;
        }
      }
      active += 1;
      settle(chunk).finally(() => {
        active -= 1;
        if (!scheduled) {
          flush();
        }
      });
    }
  };

  return (key: string, input: Input) =>
    new Promise<Output>((resolve, reject) => {
      if (!scheduled) {
        scheduled = true;
        setTimeout(flush, 0);
      }
      const entry = queue.get(key) ?? { input, waiters: [] };
      entry.waiters.push({ resolve, reject });
      queue.set(key, entry);
    });
};
