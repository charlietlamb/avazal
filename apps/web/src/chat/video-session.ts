interface Playing {
  readonly id: symbol;
  readonly pause: () => void;
}

let playing: Playing | null = null;

export const claimPlayback = (id: symbol, pause: () => void) => {
  if (playing !== null && playing.id !== id) {
    playing.pause();
  }
  playing = { id, pause };
};

export const releasePlayback = (id: symbol) => {
  if (playing?.id === id) {
    playing = null;
  }
};
