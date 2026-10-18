export const closeOnDismiss = (close: () => void) => (open: boolean) => {
  if (!open) {
    close();
  }
};
