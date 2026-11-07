interface Epoch {
  readonly epoch: number;
}

export const syncToken = (state: Epoch, version: number) =>
  `${state.epoch}-${version}`;

export const syncTokenVersion = (state: Epoch, token: string) => {
  const [epoch, version] = token.split("-").map(Number);
  return epoch === state.epoch && Number.isInteger(version)
    ? version
    : undefined;
};
