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
