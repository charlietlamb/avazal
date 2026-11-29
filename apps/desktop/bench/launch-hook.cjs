"use strict";
const { writeFileSync } = require("node:fs");
const { Session } = require("node:inspector");
const { app } = require("electron");

const link = process.env.BENCH_LAUNCH_LINK;
const profile = process.env.BENCH_PROFILE;
const on = app.on.bind(app);
const navigations = [];
globalThis.__benchNavigations = navigations;

on("web-contents-created", (_event, contents) =>
  contents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) {
      navigations.push(details.url);
    }
  })
);

app.on = (event, listener) => {
  on(event, listener);
  if (event === "open-url" && link) {
    app.on = on;
    setImmediate(() =>
      app.emit("open-url", { preventDefault: () => undefined }, link)
    );
  }
  return app;
};

const timers = new Map();
const callsite = () =>
  (new Error("callsite").stack ?? "")
    .split("\n")
    .slice(3)
    .find((line) => !line.includes("node:internal"))
    ?.trim() ?? "unknown";

for (const name of process.env.BENCH_TIMERS
  ? ["setTimeout", "setInterval", "setImmediate"]
  : []) {
  const original = globalThis[name];
  globalThis[name] = (callback, ...rest) => {
    const site = `${name} ${callsite()}`;
    return original(
      (...args) => {
        timers.set(site, (timers.get(site) ?? 0) + 1);
        return callback(...args);
      },
      ...rest
    );
  };
}
globalThis.__benchTimers = (reset) => {
  const top = [...timers].sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (reset) {
    timers.clear();
  }
  return top;
};

if (profile) {
  const session = new Session();
  session.connect();
  session.post("Profiler.enable");
  session.post("Profiler.setSamplingInterval", { interval: 200 });
  session.post("Profiler.start");
  globalThis.__benchProfile = () =>
    new Promise((done) =>
      session.post("Profiler.stop", (_error, result) => {
        writeFileSync(profile, JSON.stringify(result.profile));
        done(profile);
      })
    );
}
