# Design parity

Compares the web app's dev route (`/dev/mail?state=design…`) with the v1 artboards in Paper, on the file "Charlie" (`01M3ERGETE3X0NWW7MQ2BKS5Y1`), page "Avazal layout".

## Files

| File | What it is |
|---|---|
| `artboards.json` | Every artboard: slug, Paper node id, name, dev URL. `skipped: true` marks the ones that aren't diffed (Selected 2, and the P-6/P-7 artboards that aren't designed yet). `caret: true` keeps the text caret visible. |
| `<slug>.json` | The spec. One entry per `design:<key>` layer: `{ key, index, box, styles }`. The box is relative to the artboard. Styles are normalised (uppercase hex, px, four-side shorthand collapsed when every side is equal). |
| `<slug>@2x.png` | The reference, exported from Paper at 2x (2880×1800). |
| `tag-layers.ts` | Renames Paper layers to `design:<key>` using structural rules. |
| `export-specs.ts` | Writes `<slug>.json` and `<slug>@2x.png` from Paper. |
| `paper-client.ts` | Runs `~/.paper/bin/paper mcp` and calls Paper's MCP tools over stdio. |
| `run.ts`, `report.ts` | `design:parity`: runs Playwright, then writes `test-results/design/index.html` and `results.json`. |

## Re-export after a Paper change

Paper desktop must be running with the file open. Everything goes through the same MCP server Claude uses, launched from bun, so no manual MCP calls are needed.

```sh
bun run --cwd apps/web design:tag              # dry run: prints the keys each artboard would get
bun run --cwd apps/web design:tag -- --apply   # renames the layers in Paper (rename_nodes)
bun run --cwd apps/web design:export           # writes every <slug>.json and <slug>@2x.png
bun run --cwd apps/web design:export -- view-2-inbox-filter-pills reader-5-needs-reply-draft-ready
bun run --cwd apps/web design:export -- --specs-only
```

`design:tag` is safe to run again. Layers that already have their `design:` name are left alone. Check the dry run's counts first: a new layer that should be tagged but isn't means a rule needs changing in `tag-layers.ts`. You can also rename the layer by hand in Paper. `export-specs.ts` reads only the `design:` names, so a hand-renamed layer is picked up too.

### The MCP steps, if you do it by hand

These are the calls the scripts make, per artboard in `artboards.json`:

1. `get_tree_summary({ nodeId: <artboard id>, depth: 10 })` and collect every node named `design:<key>`, in tree order. The index is the position among nodes with the same key.
2. `get_node_info` on the artboard and on each tagged node. The box is `worldX/worldY` minus the artboard's `worldX/worldY`, plus `width/height`. Hidden nodes (`isVisible: false`) are skipped.
3. `get_computed_styles` with every tagged node, plus the node's only child when that child is a Text node. The text child supplies `color`, `fontSize`, `fontWeight` and `lineHeight` when the frame doesn't set them. Normalise these with `normalizeStyles` in `styles.ts`: color, backgroundColor, fontSize, fontWeight, lineHeight, borderRadius, borderWidth, borderColor and padding.
4. `export({ nodes: { <artboard id>: [{ format: "png", scale: "2x" }] } })`. Paper writes the file to `~/Downloads/<artboard name>@2x.png`. Move it to `apps/web/e2e/design/<slug>@2x.png`.

To tag a layer by hand, call `rename_nodes({ updates: [{ nodeId, name: "design:<key>" }] })`. Renaming doesn't change how anything looks.

## Adding an artboard

Add an entry to `artboards.json`, with the slug as the artboard name in kebab case. Then run `design:tag -- --apply`, check the keys, and run `design:export -- <slug>`. For a P-6/P-7 artboard, replace its `skipped` entry: set `id`, set `url` and drop `skipped`.

## Running the comparison

```sh
bun run --cwd apps/web design:parity                 # every artboard
bun run --cwd apps/web design:parity -- -g view-2    # one artboard (Playwright grep)
DESIGN_BASE_URL=http://127.0.0.1:3005 bun run --cwd apps/web design:parity
```

The default base URL is `http://127.0.0.1:3007`. Chrome runs at 1440×900, DPR 2, dark colour scheme, reduced motion, with `localStorage.theme = "dark"` (next-themes). The run also checks that `<html>` has the `.dark` class.

### Gates

- **Boxes:** each `[data-design]` element, matched by (key, index) in document order, must be within 1px. A spec element missing from the app counts as a box mismatch. Extra app elements are only listed.
- **Styles:** each property in the spec must be exactly equal after normalisation. Properties Paper doesn't set aren't compared.
- **Pixels outside text:** at most 0.5% may differ (pixelmatch, `threshold: 0.1`, `includeAA: false`).
- **Pixels inside text:** reported only. Text boxes come from a `Range` over every text node, plus every `<input>` with a value or placeholder.
