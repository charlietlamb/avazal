export const observeResize = (
  targets: Iterable<Element>,
  onResize: () => void
) => {
  const observer = new ResizeObserver(() => onResize());
  for (const target of targets) {
    observer.observe(target);
  }
  return () => observer.disconnect();
};
