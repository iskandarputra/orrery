<p align="center">
  <img src="docs/logo.png" alt="" width="96" height="96">
</p>

<h1 align="center">Orrery</h1>

<p align="center">
  <b>Your notes and your code, in one window.</b><br>
  A desktop markdown editor and knowledge base, with a real code editor, git and a terminal built in.
</p>

<p align="center">
  <a href="https://github.com/iskandarputra/orrery/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/iskandarputra/orrery"></a>
  <a href="https://github.com/iskandarputra/orrery/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/iskandarputra/orrery/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-blue.svg"></a>
</p>

<p align="center">
  <a href="#install"><b>Install</b></a> ·
  <a href="#what-you-get">Features</a> ·
  <a href="docs/guide.md">Full guide</a> ·
  <a href="#contributing">Contributing</a>
</p>

![A note in Orrery: headings, links, a table, a highlight and maths, with the outline beside it](docs/screenshots/editor.png)

## Why Orrery

- **Your files stay yours.** Notes are plain markdown files in a folder you choose.
- **Notes and code together.** Link a note to a source file, and see both on one map.
- **Works offline.** No account. The AI assistant is optional and off until you set it up.

## What you get

### Write

- Formatting appears as you type, and the file stays real markdown
- Tables, maths, diagrams, callouts and footnotes
- Daily notes, templates and a history of every save
- Focus mode, Vim keys and 28 themes

### Connect

- Link notes with `[[wikilinks]]` and see what links back
- Explore everything as a graph, or arrange notes on a canvas
- Search notes, code and the text inside PDFs

![The knowledge graph: notes and code files in coloured clusters, joined by their links](docs/screenshots/graph.png)

### Code

- Highlighting for 190 languages, with a minimap and change markers
- Go to definition, peek, find references and see who changed a line
- TypeScript, Python, JSON, CSS, HTML, YAML, shell, Dockerfile and Vim support
  included, and about 70 more languages once their own tools are installed
- Git and a terminal in the same window

![Peeking at where a function is used, without leaving the file](docs/screenshots/peek.png)

### Open almost anything

- **PDF:** read, highlight, sign, fill in forms and rearrange pages
- **Excalidraw:** draw, and open the same file on excalidraw.com
- **Data:** edit CSV as a grid, and browse SQLite databases
- **HTML and images:** view them without leaving the app

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/drawing.png" alt="An Excalidraw drawing of a transfer orbit"></td>
    <td width="50%"><img src="docs/screenshots/pdf.png" alt="A PDF with its outline beside the page"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/diff-terminal.png" alt="A side-by-side diff with the terminal below it"></td>
    <td width="50%"><img src="docs/screenshots/panes.png" alt="Three notes side by side in a light theme"></td>
  </tr>
</table>

### AI, if you want it

- Ask about your notes using Claude, Ollama, DeepSeek or any OpenAI-compatible API
- Connect [MCP](docs/mcp.md) tools, or let other AI apps search your notes
- Every tool asks before its first use

## Install

Linux only for now (x86-64). Download from the **[latest release](https://github.com/iskandarputra/orrery/releases/latest)**, then run one of these in your downloads folder.

**Debian or Ubuntu**, with the `.deb`:

```bash
sudo apt install ./orrery_*_amd64.deb
```

**Any other Linux**, with the AppImage:

```bash
chmod +x Orrery-*.AppImage
./Orrery-*.AppImage
```

Then open a folder and start writing.

> [!NOTE]
> Orrery is early software by one developer. Saving is built to protect your work, but keep your folder backed up or in git.

## Handy shortcuts

| Press          | To                        |
| -------------- | ------------------------- |
| `Ctrl+P`       | Open a file by name       |
| `Ctrl+Shift+P` | Run any command           |
| `Ctrl+Shift+F` | Search everything         |
| `Ctrl+Shift+G` | Open the graph            |
| `Ctrl+/`       | Switch edit, hybrid, read |
| `Ctrl+\`       | Split the window          |
| `` Ctrl+` ``   | Open the terminal         |
| `F12`          | Go to definition          |

## Learn more

- [Full guide](docs/guide.md): every feature, explained
- [PDFs](docs/pdf.md) and [MCP](docs/mcp.md): the details
- [Architecture](ARCHITECTURE.md): how it is built
- [Security](SECURITY.md): what is trusted, and how to report a problem

## Contributing

Bug reports and pull requests are welcome. To run it from source:

```bash
git clone https://github.com/iskandarputra/orrery.git
cd orrery
./orrery.sh setup
./orrery.sh dev
```

If Electron stops with a sandbox error, `./orrery.sh dev` prints the fix. See [CONTRIBUTING.md](CONTRIBUTING.md) for the rest.

## Licence

[MIT](LICENSE). Bundled fonts and libraries keep [their own licences](THIRD-PARTY-NOTICES.md).

<sub>An orrery is a clockwork model of the solar system. Inspired by [MarkText](https://github.com/marktext/marktext) and Obsidian.</sub>
