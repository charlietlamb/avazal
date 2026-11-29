import { type ComponentType, lazy, Suspense } from "react";

export const lazyComponent = <Props extends object>(
  load: () => Promise<ComponentType<Props>>
) => {
  const Lazy = lazy(() => load().then((component) => ({ default: component })));
  return (props: Props) => (
    <Suspense fallback={null}>
      <Lazy {...props} />
    </Suspense>
  );
};
