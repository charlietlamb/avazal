const pad = (value: number) => String(value).padStart(2, "0");

const parts = (seconds: number) => {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return {
    hours: Math.floor(whole / 3600),
    minutes: Math.floor((whole % 3600) / 60),
    seconds: whole % 60,
  };
};

export const mediaClock = (seconds: number) => {
  const time = parts(seconds);
  return time.hours > 0
    ? `${time.hours}:${pad(time.minutes)}:${pad(time.seconds)}`
    : `${time.minutes}:${pad(time.seconds)}`;
};

const unit = (count: number, name: string) =>
  `${count} ${name}${count === 1 ? "" : "s"}`;

export const spokenDuration = (seconds: number) => {
  const time = parts(seconds);
  const words = [
    time.hours > 0 ? unit(time.hours, "hour") : null,
    time.minutes > 0 ? unit(time.minutes, "minute") : null,
    time.seconds > 0 || (time.hours === 0 && time.minutes === 0)
      ? unit(time.seconds, "second")
      : null,
  ];
  return words.filter((word) => word !== null).join(", ");
};
