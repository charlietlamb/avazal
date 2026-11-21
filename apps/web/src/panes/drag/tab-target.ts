/* Over the tab strip a dragged pane or link becomes a tab of its own, after the last tab. */
export const overTabStrip = (x: number, y: number) => {
  const box = document
    .querySelector("[data-tab-strip]")
    ?.getBoundingClientRect();
  return (
    box !== undefined &&
    x >= box.left &&
    x <= box.right &&
    y >= box.top &&
    y <= box.bottom
  );
};
