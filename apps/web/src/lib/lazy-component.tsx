import { type ComponentType, lazy, Suspense, useState } from "react";

export const lazyComponent = <Props extends object>(
  load: () => Promise<ComponentType<Props>>
) => {
  let loaded: ComponentType<Props> | null = null;
  let loading: Promise<ComponentType<Props>> | null = null;
  const preload = () => {
    loading ??= load().then(
      (component) => {
        loaded = component;
        return component;
      },
      (error: unknown) => {
        loading = null;
        throw error;
      }
    );
    return loading;
  };
  const Lazy = lazy(() =>
    preload().then((component) => ({ default: component }))
  );
  function LazyComponent(props: Props) {
    const [Loaded] = useState(() => loaded);
    return Loaded === null ? (
      <Suspense fallback={null}>
        <Lazy {...props} />
      </Suspense>
    ) : (
      <Loaded {...props} />
    );
  }
  return Object.assign(LazyComponent, { preload });
};
