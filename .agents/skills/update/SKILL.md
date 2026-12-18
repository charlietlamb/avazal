---
name: update
description: Publish main as a new Avazal desktop release to S3 and CloudFront so every user's app updates and downloads.avazal.com serves it. Use for /update, "ship an update", "push an update to users", "release the desktop app", "publish main".
---

# Publish an update

Builds `origin/main`, signs it and uploads it to the configured S3 release bucket behind CloudFront. Installed apps check the feed on launch, every five minutes, and on focus or wake when the last check is over a minute old, until an update is staged; they retry two minutes after a failure, download in the background and install on quit or from the titlebar Update button, which appears once macOS has staged the update. An app the user can't replace, or a release macOS refuses (a different signing identity), shows a Download button instead. Builds up to 0.2.11 were self-signed and can't update to Developer ID releases at all; they need one manual reinstall. Avazal → Check for Updates… checks on demand and offers Restart Now the moment the update is staged. An app opened straight from the disk image cannot update in place, so it offers to move itself to Applications. New users download the latest from the download origin’s `/mac/Avazal-arm64.dmg` (Apple Silicon) or `/mac/Avazal-x64.dmg` (Intel). `bash apps/desktop/e2e/update/run.sh` runs every update path against signed QA builds on a Mac.

This is not `/update-local`, which rebuilds a local installed app and deploys the server.

## Ship

From the repository root on an authorized release Mac:

```bash
bun desktop:ship
```

It builds in `~/Library/Caches/Avazal/ship/checkout`, a detached worktree at `origin/main`, so uncommitted edits in the main checkout are never shipped. The version defaults to the next patch after the published one; pass `bun desktop:ship 0.3.0` for a minor or major bump. If the published release already carries `origin/main`'s commit it prints that and stops.

It signs with the Developer ID certificate and notarizes with the App Store Connect key, both read from the authorized Infisical project’s production `/desktop` folder. Both the local and GitHub release paths require the Developer ID Application identity trusted by the installed app; `CSC_NAME` only applies to local and dev builds. Before uploading, the release checks both architectures for the expected signing identity, a stapled notarization ticket, and Gatekeeper acceptance. Local builds wait while the certificate is loaded. It also needs AWS credentials that can write the bucket and invalidate the distribution (`aws sts get-caller-identity`). If either is missing, say so; don't substitute another identity or skip notarization. Don't import the certificate into the login keychain: `desktop:update` picks up a Developer ID identity it finds there.

`bun desktop:ship --ci [version]` runs the same release on GitHub Actions instead (Desktop release workflow, macOS runner). Use it only when asked or when the Mac is unavailable, and check the run started: it stays blocked while the GitHub account has a billing or spending-limit problem. Report that annotation if `gh run view` shows it.

## Verify

Set `DOWNLOAD_ORIGIN` to the configured CloudFront download origin.

```bash
curl -fsS "${DOWNLOAD_ORIGIN:?Set the download origin}/mac/release.json"
curl -fsS "${DOWNLOAD_ORIGIN:?Set the download origin}/mac/latest-mac.yml" | head -3
curl -fsSI "${DOWNLOAD_ORIGIN:?Set the download origin}/mac/Avazal-arm64.dmg" | grep -i content-disposition
```

`release.json` must show the new version and `origin/main`'s commit, `latest-mac.yml` the same version, and the dmg's filename the new version.

## Report

The version, the commit and its subject, how it was built (Mac or CI), and the download links.
