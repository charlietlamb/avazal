# 0025. Performance test proxy

Status: Accepted

## Context

Page-load benchmarks must resemble production: HTTP/2 serving and a warm HTTP cache. The e2e stack speaks HTTP/1.1, and Playwright's usual interception disables the browser cache.

## Decisions

### Benchmarks run behind an HTTP/2 proxy

Production serves the web app over HTTP/2; the e2e stack speaks HTTP/1.1, whose six connections per host queue images behind API calls. `startH2Proxy` fronts the stack so timings are not distorted. Applies to `apps/web/scripts/perf/h2-proxy.ts` (`startH2Proxy`).

### The proxy certificate is trusted by key

Trusting the key with `--ignore-certificate-errors-spki-list`, rather than ignoring certificate errors, keeps Chromium's HTTP cache on: it skips caching for sites with certificate errors. Applies to `apps/web/scripts/perf/h2-proxy.ts` (`trustArgs`).

### Slack canvas requests are intercepted over CDP

`stubSlackCanvas` intercepts over CDP rather than `page.route`, which turns Chromium's HTTP cache off and makes every warm load refetch its scripts. Applies to `apps/web/scripts/perf/slack-canvas-stub.ts` (`stubSlackCanvas`).
