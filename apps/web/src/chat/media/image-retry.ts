import { attemptSource, retryDelay } from "@/chat/media/image-load";

const MAX_ATTEMPTS = 8;

/* For images outside React: retries our own file routes after a failure, backing off like useImageLoad. */
export const retryImageOnError = (image: HTMLImageElement, source: string) => {
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const retry = () => {
    if (attempt >= MAX_ATTEMPTS || !source.startsWith("/")) {
      return;
    }
    timer = setTimeout(() => {
      attempt += 1;
      image.src = attemptSource(source, attempt);
    }, retryDelay(attempt));
  };
  image.addEventListener("error", retry);
  return () => {
    clearTimeout(timer);
    image.removeEventListener("error", retry);
  };
};
