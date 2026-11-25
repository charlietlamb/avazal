import { useLayoutEffect, useRef, useState } from "react";

type Callbacks<T> = {
  readonly [K in keyof T]: (...args: never[]) => unknown;
};

export const useStableCallbacks = <T extends Callbacks<T>>(latest: T): T => {
  const ref = useRef(latest);
  useLayoutEffect(() => {
    ref.current = latest;
  });
  const [stable] = useState(
    () =>
      Object.fromEntries(
        Object.keys(latest).map((key) => [
          key,
          (...args: never[]) => ref.current[key as keyof T](...args),
        ])
      ) as T
  );
  return stable;
};
