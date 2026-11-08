import { describe, expect, test } from "bun:test";
import { createMediaStore, IDLE_MEDIA } from "@avazal/ui/lib/media/media-store";

class FakeVideo extends EventTarget {
  buffered = { length: 1, start: () => 0, end: () => 8 };
  currentTime = 0;
  duration = 20;
  ended = false;
  error: { code: number } | null = null;
  muted = false;
  paused = true;
  playbackRate = 1;
  readyState = 0;
  seeking = false;
  volume = 1;
}

const setup = () => {
  const store = createMediaStore();
  const video = new FakeVideo();
  let updates = 0;
  store.subscribe(() => {
    updates += 1;
  });
  store.attach(video as unknown as HTMLMediaElement);
  return { store, video, updates: () => updates };
};

describe("media store", () => {
  test("reads the element on attach and on each media event", () => {
    const { store, video } = setup();
    expect(store.get()).toMatchObject({
      duration: 20,
      bufferedEnd: 8,
      paused: true,
    });
    video.paused = false;
    video.currentTime = 3;
    video.dispatchEvent(new Event("playing"));
    expect(store.get()).toMatchObject({
      paused: false,
      started: true,
      currentTime: 3,
    });
  });

  test("waits only while playing without enough data", () => {
    const { store, video } = setup();
    video.paused = false;
    video.dispatchEvent(new Event("play"));
    expect(store.get().waiting).toBe(true);
    video.readyState = 4;
    video.dispatchEvent(new Event("playing"));
    expect(store.get().waiting).toBe(false);
    video.paused = true;
    video.dispatchEvent(new Event("waiting"));
    expect(store.get().waiting).toBe(false);
  });

  test("reports media errors and forgets the element on detach", () => {
    const { store, video, updates } = setup();
    video.error = { code: 4 };
    video.dispatchEvent(new Event("error"));
    expect(store.get().errorCode).toBe(4);
    store.attach(null);
    const before = updates();
    video.dispatchEvent(new Event("timeupdate"));
    expect(updates()).toBe(before);
    expect(store.get()).toEqual(IDLE_MEDIA);
  });
});
