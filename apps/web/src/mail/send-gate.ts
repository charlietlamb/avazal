export const makeSendGate = () => {
  let inFlight = false;
  return {
    run: async (send: () => Promise<void>) => {
      if (inFlight) {
        return false;
      }
      inFlight = true;
      try {
        await send();
        return true;
      } finally {
        inFlight = false;
      }
    },
  };
};
