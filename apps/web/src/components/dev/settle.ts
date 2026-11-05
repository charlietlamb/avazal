export const settle = <Value = void>(value?: Value, delay = 400) =>
  new Promise<Value>((resolve) =>
    setTimeout(() => resolve(value as Value), delay)
  );

export const pending = <Value>() => new Promise<Value>(() => undefined);

export const later = <Value>(value: () => Value, delay: number) =>
  new Promise<Value>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(value());
      } catch (error) {
        reject(error);
      }
    }, delay);
  });
