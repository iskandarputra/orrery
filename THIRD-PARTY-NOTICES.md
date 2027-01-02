# Third-party notices

Orrery is MIT licensed (see [LICENSE](LICENSE)). It redistributes the fonts and
libraries below, which carry their own terms.

This page is the summary. The full licence text and copyright notice of every
package and crate comes with the application, in
`resources/licenses/THIRD-PARTY-LICENSES.txt` where it is installed.

Nearly all of it is permissive. One library is not: `elkjs`, which lays out some
mermaid diagrams, is offered under EPL-2.0 or GPL-3.0-or-later. Orrery uses it
under EPL-2.0, unmodified. That licence covers `elkjs` itself and not the rest of
the application. Its source is at
[github.com/kieler/elkjs](https://github.com/kieler/elkjs).

## Fonts bundled in the application

Font licences generally require the licence text and copyright notice to travel
with the font, so both are shipped: the full texts are in [`licenses/`](licenses/),
and the build copies them next to the fonts it installs.

### Editor and terminal

| Font                    | Licence     | Copyright                                                          |
| ----------------------- | ----------- | ------------------------------------------------------------------ |
| MesloLGL Nerd Font Mono | Apache-2.0  | 2009, 2010, 2013 André Berg; Nerd Fonts patches by Ryan L McIntyre |
| Inter                   | SIL OFL 1.1 | The Inter Project Authors                                          |
| JetBrains Mono          | SIL OFL 1.1 | The JetBrains Mono Project Authors                                 |
| Newsreader              | SIL OFL 1.1 | The Newsreader Project Authors                                     |

### Drawing surface

Copied out of `@excalidraw/excalidraw` at build time by
[`scripts/sync-assets.mjs`](scripts/sync-assets.mjs), because Excalidraw
otherwise fetches them from a CDN that a desktop application cannot reach.

| Font          | Licence     | Copyright                                                                                                    |
| ------------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| Excalifont    | SIL OFL 1.1 | 2024 Excalidraw. Excalifont is a trademark of Excalidraw                                                     |
| Virgil        | SIL OFL 1.1 | Excalidraw                                                                                                   |
| Comic Shanns  | MIT         | 2018 Shannon Miwa; 2023 Jesus Gonzalez; 2023 Rodrigo Batista de Moraes; 2024 Fini Jastrow; 2024 Kyle Beechly |
| Nunito        | SIL OFL 1.1 | The Nunito Project Authors                                                                                   |
| Assistant     | SIL OFL 1.1 | The Assistant Project Authors                                                                                |
| Cascadia Code | SIL OFL 1.1 | Microsoft Corporation                                                                                        |
| Lilita One    | SIL OFL 1.1 | The Lilita One Project Authors                                                                               |
| Liberation    | SIL OFL 1.1 | Red Hat, Inc.                                                                                                |

The CJK face (Xiaolai) is deliberately not shipped: it is 13 MB of the 14 MB and
is needed only for CJK text in a drawing, which falls back to a system font.

## File-type icons

The marks the file tree draws for each language, folder and file type come from
the [Material Icon Theme](https://github.com/PKief/vscode-material-icon-theme),
pinned to v5.38.1. Orrery drew its own before: nine stroke glyphs and a colour
per language, which meant Python, C, C++, Rust and TypeScript were the same
picture in five shades: in a tree of siblings, a list of identical files.

Only the icons the app actually names are vendored, 76 of the 904 upstream and
about 34 kB, by [`scripts/sync-file-icons.mjs`](scripts/sync-file-icons.mjs).
They are committed to the repository, so a build never reaches the network.

| Set                 | Licence | Copyright                |
| ------------------- | ------- | ------------------------ |
| Material Icon Theme | MIT     | 2025 Material Extensions |

The full text is in [`licenses/MIT-material-icon-theme.txt`](licenses/MIT-material-icon-theme.txt)
and beside the icons themselves in `src/renderer/src/assets/file-icons/LICENSE`.

The logos within remain the trademarks of their respective owners; they are used
here to identify a file's type, which is what they are for.

## Notable libraries

The full list is written each time the application is packaged. `npm run licenses`
writes it to `licenses/` to be read.

| Library                                     | Licence                                          |
| ------------------------------------------- | ------------------------------------------------ |
| Electron, React, CodeMirror 6, Zustand, zod | MIT                                              |
| `@excalidraw/excalidraw`                    | MIT                                              |
| `@replit/codemirror-minimap`                | MIT                                              |
| `node-pty`, `@xterm/xterm`                  | MIT                                              |
| `@modelcontextprotocol/sdk`                 | MIT                                              |
| `typescript`, `typescript-language-server`  | Apache-2.0                                       |
| `pyright`, `bash-language-server`           | MIT                                              |
| `vscode-langservers-extracted`              | MIT                                              |
| `yaml-language-server`                      | MIT                                              |
| `dompurify`                                 | MPL-2.0 OR Apache-2.0 (used under Apache-2.0)    |
| `pako`                                      | MIT AND Zlib                                     |
| `elkjs`, through `mermaid`                  | EPL-2.0 OR GPL-3.0-or-later (used under EPL-2.0) |

Electron bundles Chromium (BSD-3-Clause and others) and Node.js (MIT); their
notices ship inside the Electron distribution.

## Reading and editing PDFs

Three engines, and the data they need, are shipped with the application rather
than fetched: an editor that cannot open a document without a network is not one
anybody can rely on.

| Component                                    | Licence                              | What it does                             |
| -------------------------------------------- | ------------------------------------ | ---------------------------------------- |
| `pdfjs-dist` (PDF.js)                        | Apache-2.0, Mozilla Foundation       | Draws pages, and reads their text        |
| `pdfjs-dist` CMaps and standard fonts        | Apache-2.0, and Adobe's CMap licence | CJK encodings, the fourteen base fonts   |
| PDFium, through `@embedpdf/pdfium`           | BSD-3-Clause (wrapper MIT)           | Rearranges pages and edits their objects |
| `tesseract.js`, `tesseract.js-core`          | Apache-2.0                           | Recognises text on scanned pages         |
| `eng.traineddata` (`@tesseract.js-data/eng`) | Apache-2.0, Google tessdata          | The English training data                |

PDFium carries Google's and Foxit's copyright notices in
`node_modules/@embedpdf/pdfium`; PDF.js ships its Apache licence beside the
copies of its data files, in `pdfjs/LICENSE` inside the application.

## The Rust sidecar

`native/orrery-sidecar` depends on `serde`, `serde_json` and `regex`, each MIT OR
Apache-2.0, and `ignore`, which is Unlicense OR MIT. All are used under MIT.
Everything they bring with them is in the full list too.
