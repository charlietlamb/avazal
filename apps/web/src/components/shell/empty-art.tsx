import { useId } from "react";

export function CalendarArt() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="96"
      viewBox="0 0 132 96"
      width="132"
    >
      <path
        className="fill-art-left stroke-art-line"
        d="M16.9 56.6L69.6 87.0L69.6 81.8L16.9 51.4Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-right stroke-art-line"
        d="M115.7 60.4L69.6 87.0L69.6 81.8L115.7 55.2Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-face stroke-art-line"
        d="M63.0 24.8L115.7 55.2L69.6 81.8L16.9 51.4Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-line"
        d="M52.7 30.7L105.4 61.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M53.1 35.7L61.4 40.5L54.6 44.5L46.2 39.7Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M64.9 42.5L73.2 47.3L66.3 51.3L58.0 46.5Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M76.7 49.3L85.0 54.1L78.1 58.1L69.8 53.3Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M88.4 56.1L96.7 60.9L89.8 64.8L81.5 60.1Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M42.8 41.7L51.1 46.5L44.2 50.4L35.9 45.6Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M54.6 48.5L62.9 53.3L56.0 57.2L47.7 52.4Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-accent stroke-art-accent-line"
        d="M66.3 55.3L74.6 60.1L67.7 64.0L59.4 59.2Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M78.1 62.0L86.4 66.8L79.5 70.8L71.2 66.0Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M32.4 47.6L40.8 52.4L33.9 56.4L25.6 51.6Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M44.2 54.4L52.5 59.2L45.6 63.2L37.3 58.4Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M56.0 61.2L64.3 66.0L57.4 70.0L49.1 65.2Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-cell stroke-art-soft"
        d="M67.7 68.0L76.1 72.8L69.2 76.8L60.9 72.0Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="stroke-art-line"
        d="M70.2 35.8v-9a2.4 2.4 0 0 1 4.8 0v3"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-line"
        d="M98.2 52.0v-9a2.4 2.4 0 0 1 4.8 0v3"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
    </svg>
  );
}

export function InboxArt() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="96"
      viewBox="0 14 132 96"
      width="132"
    >
      <path
        className="fill-art-left stroke-art-soft"
        d="M64.0 46.9L107.6 72.1L107.6 62.2L64.0 37.0Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-right stroke-art-soft"
        d="M64.0 46.9L28.1 67.6L28.1 57.7L64.0 37.0Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-well stroke-art-soft"
        d="M64.0 46.9L107.6 72.1L71.8 92.8L28.1 67.6Z"
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <path
        className="fill-art-shadow"
        d="M64.4 57.5L92.4 73.7L72.2 85.4L44.1 69.2Z"
      />
      <path
        className="fill-art-left stroke-art-line"
        d="M20.4 71.2L71.8 100.9L71.8 87.4L20.4 57.7Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-right stroke-art-line"
        d="M115.4 75.7L71.8 100.9L71.8 87.4L115.4 62.2Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-face stroke-art-line"
        d="M64.0 32.5L115.4 62.2L71.8 87.4L20.4 57.7ZM64.0 37.0L107.6 62.2L71.8 82.9L28.1 57.7Z"
        fillRule="evenodd"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-face stroke-art-line"
        d="M64.4 30.5L92.4 46.7L72.2 58.4L44.1 42.2Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-line"
        d="M64.4 30.5L66.0 43.1M44.1 42.2L66.0 43.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
    </svg>
  );
}

const CHAT_SLABS: readonly {
  readonly d: string;
  readonly fill: string;
}[] = [
  { d: "M16.9 56.6L69.6 87.0L69.6 81.8L16.9 51.4Z", fill: "fill-art-left" },
  { d: "M115.7 60.4L69.6 87.0L69.6 81.8L115.7 55.2Z", fill: "fill-art-right" },
  { d: "M63.0 24.8L115.7 55.2L69.6 81.8L16.9 51.4Z", fill: "fill-art-face" },
  { d: "M77.7 30.1L100.9 43.5L100.9 47.5L77.7 34.1Z", fill: "fill-art-left" },
  {
    d: "M113.3 36.3L100.9 43.5L100.9 47.5L113.3 40.3Z",
    fill: "fill-art-right",
  },
  { d: "M90.1 22.9L113.3 36.3L100.9 43.5L77.7 30.1Z", fill: "fill-art-face" },
  { d: "M83.5 37.5L87.7 39.9L82.0 43.5Z", fill: "fill-art-left" },
];

const CHAT_CELLS: readonly string[] = [
  "M63.6 33.1L71.9 37.9L65.0 41.9L56.7 37.1Z",
  "M74.3 40.9L102.5 57.2L98.4 59.6L70.2 43.3Z",
  "M64.3 46.7L85.9 59.2L81.7 61.6L60.2 49.1Z",
  "M43.6 44.7L51.9 49.5L45.0 53.5L36.7 48.7Z",
  "M54.3 52.5L79.2 66.9L75.1 69.3L50.2 54.9Z",
];

const CHAT_DOTS: readonly string[] = [
  "M90.9 30.5m-1.4 0a1.4 0.9 0 1 0 2.8 0a1.4 0.9 0 1 0 -2.8 0",
  "M95.5 33.2m-1.4 0a1.4 0.9 0 1 0 2.8 0a1.4 0.9 0 1 0 -2.8 0",
  "M100.2 35.9m-1.4 0a1.4 0.9 0 1 0 2.8 0a1.4 0.9 0 1 0 -2.8 0",
];

export function ChatArt() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="96"
      viewBox="0 6 132 96"
      width="132"
    >
      {CHAT_SLABS.slice(0, 3).map(({ d, fill }) => (
        <path
          className={`${fill} stroke-art-line`}
          d={d}
          key={d}
          strokeLinejoin="round"
          strokeWidth={1.25}
        />
      ))}
      {CHAT_CELLS.map((d) => (
        <path
          className="fill-art-cell stroke-art-soft"
          d={d}
          key={d}
          strokeLinejoin="round"
        />
      ))}
      <path
        className="fill-art-accent stroke-art-accent-line"
        d="M53.6 38.9L61.9 43.7L55.0 47.7L46.7 42.9Z"
        strokeLinejoin="round"
      />
      {CHAT_SLABS.slice(3).map(({ d, fill }) => (
        <path
          className={`${fill} stroke-art-line`}
          d={d}
          key={d}
          strokeLinejoin="round"
          strokeWidth={1.25}
        />
      ))}
      {CHAT_DOTS.map((d) => (
        <path className="fill-art-line" d={d} key={d} />
      ))}
    </svg>
  );
}

export function BellArt() {
  const face = useId();
  const fill = `url(#${face})`;
  return (
    <svg
      aria-hidden="true"
      data-art="bell"
      fill="none"
      height="96"
      viewBox="-66 -64.9 132 96"
      width="132"
    >
      <defs>
        <linearGradient id={face} x1="0" x2="0.35" y1="0" y2="1">
          <stop className="[stop-color:var(--art-face)]" offset="0" />
          <stop className="[stop-color:var(--art-left)]" offset="1" />
        </linearGradient>
      </defs>
      <path
        className="fill-art-left stroke-art-line"
        d="M-36.7 -5.0L-36.7 0.0A36.7 21.2 0 0 0 36.7 0.0L36.7 -5.0Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-line"
        d="M-36.7 -5.0a36.7 21.2 0 1 0 73.5 0a36.7 21.2 0 1 0 -73.5 0Z"
        fill={fill}
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-soft"
        d="M-25.7 -5.0a25.7 14.8 0 1 0 51.4 0a25.7 14.8 0 1 0 -51.4 0Z"
        strokeLinejoin="round"
      />
      <path
        className="fill-art-shadow"
        d="M-17.1 -5.0a17.1 9.9 0 1 0 34.3 0a17.1 9.9 0 1 0 -34.3 0Z"
      />
      <path
        className="fill-art-right stroke-art-line"
        d="M-16.6 -12.4L-12.6 -18.4C-12.6 -36.4 -9.6 -48.4 2.4 -48.4C14.4 -48.4 17.4 -36.4 17.4 -18.4L21.4 -12.4Z"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-line"
        d="M-19.0 -11.0L-15.0 -17.0C-15.0 -35.0 -12.0 -47.0 0.0 -47.0C12.0 -47.0 15.0 -35.0 15.0 -17.0L19.0 -11.0Z"
        fill={fill}
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-line"
        d="M-19.0 -11.0L19.0 -11.0"
        strokeLinecap="round"
        strokeWidth={1.25}
      />
      <path
        className="stroke-art-soft"
        d="M-11.0 -27.0C-11.0 -37.0 -7.0 -42.0 -3.0 -43.0"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="fill-art-cell stroke-art-line"
        d="M-3.4 -9.0a3.4 2.2 0 1 0 6.8 0"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-face stroke-art-line"
        d="M-3.0 -49.5a3 3 0 1 1 6 0"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
      <path
        className="fill-art-accent stroke-art-accent-line"
        d="M8.5 -43.0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0Z"
        strokeLinejoin="round"
      />
      <path
        className="stroke-art-face"
        d="M12.3 -42.8L14.2 -40.9L17.9 -44.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.25}
      />
    </svg>
  );
}
