export const CONFIRM_OPT_IN = "LEDGER_OPEN_CONFIRM";

export const confirmOptedIn = () => Bun.env[CONFIRM_OPT_IN] === "1";

export const requireConfirmOptIn = (what: string) => {
  if (!confirmOptedIn()) {
    throw new Error(
      `${what} opens held-out confirm labels: set ${CONFIRM_OPT_IN}=1 to load it`
    );
  }
};
