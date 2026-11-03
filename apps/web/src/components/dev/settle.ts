export const settle = <Value = void>(value?: Value, delay = 400) =>
  new Promise<Value>((resolve) =>
    setTimeout(() => resolve(value as Value), delay)
  );
