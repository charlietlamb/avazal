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
  run: (inputs: readonly Input[]) => Promise<readonly Output[]>
) => {
  let queue = new Map<string, Entry<Input, Output>>();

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

  const flush = async () => {
    const entries = [...queue.values()];
    queue = new Map();
    for (let start = 0; start < entries.length; start += limit) {
      await settle(entries.slice(start, start + limit));
    }
  };

  return (key: string, input: Input) =>
    new Promise<Output>((resolve, reject) => {
      if (queue.size === 0) {
        setTimeout(flush, 0);
      }
      const entry = queue.get(key) ?? { input, waiters: [] };
      entry.waiters.push({ resolve, reject });
      queue.set(key, entry);
    });
};
