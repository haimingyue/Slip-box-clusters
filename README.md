# Slip-box Clusters

[简体中文](./README.zh-CN.md) · [Screenshot gallery](./screenshots/en/)

See how a thought branches across your notes. Slip-box Clusters follows the `up` property to draw sequences of cards in Obsidian. Zoom from the whole collection to a single branch, follow a citation, then open the branch on a new canvas to start writing.

![A cluster of eight cards with two external links and a note preview](./screenshots/en/02-branch.png)

## Connect two notes

1. Create a folder called `Slip-box` in your vault. Add notes named `1-1 Where people linger` and `1-1a A place to sit`.
2. In the second note, add an `up` property that links to the first. In source mode, place this at the top of the file.

```yaml
---
up: "[[1-1 Where people linger]]"
---
```

3. Run **Browse card clusters** from the command palette or click the fork icon in the ribbon. Select **Clusters**, then open the first cluster. Add a second note with the same parent to see the branch split.

The property also accepts a list of links. Any cards connected by a chain of `up` links belong to the same cluster. Multiple parents can join sequences. File numbers are optional and help with sorting. Ordinary links in the body can connect different clusters without merging them.

## Explore the map

![Eight clusters and two standalone cards on a zoomable map](./screenshots/en/01-overview.png)

- **Open card map** shows all cards in the selected folder. Turn on **Cluster zoom** to see one circle per cluster. The number is the card count. Hollow circles are standalone cards. Click a cluster or scroll over it to see individual cards.
- On the collection map, **solid lines** show `up` relationships. **Dashed lines** show cross-links, including backlinks. Thicker dashes between collapsed clusters indicate more linked card pairs. The colors and distance help distinguish clusters and have no semantic meaning.
- Search by title or ID and press Enter to step through matches. From an open note, run **Find current note in its cluster**. In the zoomable map, use the arrow keys to pan, + and − to zoom, and Home to reset.
- In diagrams of up to 160 cards, **ID sequence** connects peers such as `1-8a`, `1-8b` and `1-8c` horizontally. `1-8a1` and `1-8a2` form a branch from `1-8a`. Gray dotted links show parent relationships used to place cards outside the sequence. Choose **Up links** to see the original parent graph. This layout is used automatically if no sequence can be inferred. Title and ID labels work in both layouts. The outline, note details, cluster membership and canvas creation always use the original links.
- Inside a cluster, select a card to read an excerpt, trace its parents, and check incoming and outgoing links. Click a purple external card to follow it and use the back arrow to return. Choose **List** for a compact outline.
- **Needs review** identifies cycles, self-links, unresolved parents and links to parents outside the selected folder.

Above 160 cards the map automatically uses cluster zoom. The same limit applies to individual branch diagrams. Large branches expand in stages. The map limits visible edges and detail during movement. Use card details for the full paginated list of relationships. Initial indexing depends on device memory, the metadata cache and link density.

![Read peer IDs along the horizontal line and follow suffixes above it](./screenshots/en/05-sequence.png)

[Browse clusters in dark mode](./screenshots/en/03-clusters.png) · [See the full card map](./screenshots/en/04-map.png) · [Narrow layout](./screenshots/en/mobile-02-branch.png)

## Write on a canvas

Enable the **Canvas** core plugin. Inside a cluster, choose **Compose** to create a new `.canvas` file with an arrow from each parent to its children. Use the adjacent menu to include directly linked cards from other clusters. They appear once each in a separate column.

The default destination is `Writing/` in English and `创作/` in Chinese. If only one of these folders exists, the plugin reuses it in either language. Existing canvases are preserved by adding a number to the new filename. Canvases with more than 1,000 cards are saved first and opened only on request.

Move cards and rearrange arrows freely. The layout is a snapshot and never changes the notes’ `up` properties. **Editing a file card’s text edits the original note.** Add a text card for a separate draft.

## Install and configure

For a manual install, use Obsidian 1.6.0 or later. Put the release files `manifest.json`, `main.js` and `styles.css` directly inside `.obsidian/plugins/slipbox-clusters/` in your vault. Reload Obsidian and enable **Slip-box Clusters** under **Settings → Community plugins**.

In **Settings → Slip-box Clusters**, enter a vault-relative folder or `/` for the entire vault and choose **Apply**. The default is `Slip-box` including subfolders. Folders named `attachment`, `attachments`, `assets` or `附件` and files ending in `.excalidraw.md` are skipped.

The interface follows the Obsidian language when loaded. Chinese locales use Simplified Chinese and all other locales use English. Reload after changing the app language. Note titles and content stay in their original language.

## Privacy

Free to use, with no account, network requests, ads or telemetry. The plugin works inside your vault. It saves the folder setting, indexes metadata in memory and reads note excerpts on demand. Compose creates new canvases and their folder as needed. The plugin never rewrites your Markdown files.

## Build and test

Run `node build.cjs` to generate `main.js` and `node test.cjs` to test grouping, localization and canvas creation. Neither command needs third-party packages.

For developer checks use Node.js 24 and pnpm 11.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm lint
pnpm exec playwright install chromium
pnpm screenshots
node stress.cjs
```

You can point the `CHROME` environment variable at an existing Chromium executable instead of downloading one. The screenshot and stress scripts run the built plugin against synthetic data in a local browser with simulated Obsidian APIs. The pictures use fictional city notes. Narrow layouts preview mobile sizing. Benchmark results exclude Obsidian startup, disk sync and other plugins.

## License

[MIT](./LICENSE) © 2026 逃离平庸. Screenshots use [Lucide and Feather icons](./screenshots/ICON-LICENSE.txt).
