import { useLayoutEffect, useState } from "react";

type Callbacks<T> = {
  readonly [K in keyof T]: (...args: never[]) => unknown;
};

export const useStableCallbacks = <T extends Callbacks<T>>(latest: T): T => {
  const [{ update, stable }] = useState(() => {
    let current = latest;
    return {
      update: (next: T) => {
        current = next;
      },
      stable: Object.fromEntries(
        Object.keys(latest).map((key) => [
          key,
          (...args: never[]) => current[key as keyof T](...args),
        ])
      ) as T,
    };
  });
  useLayoutEffect(() => {
    update(latest);
  }, [latest, update]);
  return stable;
};
