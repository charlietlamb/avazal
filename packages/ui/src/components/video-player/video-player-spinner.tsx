export function VideoPlayerSpinner() {
  return (
    <svg
      aria-hidden="true"
      className="size-4.5 animate-spin stroke-media-ink motion-reduce:animate-none"
      fill="none"
      viewBox="0 0 16 16"
    >
      <circle className="opacity-25" cx="8" cy="8" r="6" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" strokeLinecap="round" strokeWidth="2" />
    </svg>
  );
}
