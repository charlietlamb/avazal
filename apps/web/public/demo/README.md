# Demo avatars and logos

Offline assets for the demo org (`bun run demo:up`). The web app serves them from `/demo/avatars` and `/demo/logos`; `packages/fixtures/src/story.ts` points every person and company at them.

## Avatars

Every person, internal and external, is drawn in DiceBear's [Notionists](https://www.dicebear.com/styles/notionists/) style with the greyscale palette: background `ececed`, ink `3b3d42`, paper `fafafa`. This matches `https://api.dicebear.com/10.x/notionists/svg?backgroundColor=ececed&inkColor=3b3d42&paperColor=fafafa`. Each face is seeded by the person's full name, so it stays the same across reseeds and resets.

`bun run demo:avatars` regenerates the SVGs offline with `@dicebear/core` 10.7.0 and `@dicebear/styles` 10.6.0, both pinned in the root catalog. `packages/fixtures/src/avatars.test.ts` fails if a committed file differs from a fresh render.

Licence: "Notionists" by [Zoish](https://bio.link/heyzoish) ([source](https://heyzoish.gumroad.com/l/notionists)), remixed by DiceBear, is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). This is stated in the `meta.license` block of `@dicebear/styles@10.6.0/src/notionists.json` and in that package's `LICENSE.md`, and is embedded in each SVG's metadata. The DiceBear code is MIT. The faces are illustrations and do not depict real people.

## Logos

Company tiles are 64px SVGs. Glyphs come from [Simple Icons](https://simpleicons.org) 16.38.1 (CC0 1.0) on the brand colour. Amazon, OpenAI, Salesforce, Adobe, Ramp, a16z and Sequoia are not in Simple Icons, so they are plain monogram tiles; Microsoft is drawn from its four squares. `brindle.svg` is the fictional home company's mark, copied from `apps/web/public/dev/logos`.

Logos remain trademarks of their owners and are used only to identify the companies in local demos.
