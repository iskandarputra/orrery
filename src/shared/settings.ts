import { z } from 'zod'
import type { McpServerConfig } from '@core/mcp-config'
import type { HtmlTrustEntry } from '@core/html-trust'
import { VIEW_MODES } from '@core/view-mode'

/**
 * Persisted user settings. The zod schema is the single source of truth:
 * main validates on load/save, renderer gets the inferred type.
 * Bump `schemaVersion` and add a migration in SettingsStore when changing shape.
 */
/**
 * The right-hand panels, by name.
 *
 * Here rather than in the renderer's `SidePanel` union because two settings
 * store one — the panel that is open, and the panel a saved workspace restores
 * — and a name that reaches disk has to be validated on the way back in.
 */
export const sidePanelSchema = z.enum([
  'outline',
  'backlinks',
  'outgoing',
  'ai',
  'stats',
  'analysis',
  'references',
  'tags',
  'history',
  'mcp'
])

/**
 * One MCP server, as it is written to disk.
 *
 * Typed against `McpServerConfig` from `core/` rather than inferred back out of
 * zod: the shape is a decision the pure module owns, and this is the boundary
 * that has to prove a file on disk still matches it.
 */
export const mcpServerSchema: z.ZodType<McpServerConfig> = z.union([
  z.object({
    id: z.string().min(1),
    name: z.string(),
    enabled: z.boolean().default(true),
    transport: z.literal('stdio'),
    command: z.string(),
    args: z.array(z.string()).default([]),
    env: z.record(z.string(), z.string()).default({}),
    cwd: z.string().default('')
  }),
  z.object({
    id: z.string().min(1),
    name: z.string(),
    enabled: z.boolean().default(true),
    transport: z.literal('http'),
    url: z.string(),
    headers: z.record(z.string(), z.string()).default({})
  })
])

/**
 * One remembered consent about an HTML page.
 *
 * Typed against `HtmlTrustEntry` from `core/`, the same way `mcpServerSchema`
 * is, and for the same reason: the shape is the pure module's decision and this
 * is the boundary that has to prove a file on disk still matches it.
 */
export const htmlTrustEntrySchema: z.ZodType<HtmlTrustEntry> = z.object({
  fingerprint: z.string(),
  scripts: z.boolean().default(false),
  remote: z.boolean().default(false),
  at: z.number().default(0)
})

export const settingsSchema = z.object({
  /**
   * A stamp, not a gate.
   *
   * It was `z.literal(1)`, which meant that raising it — the very thing the
   * note above says to do when the shape changes — would reject every file
   * already on disk, and `load()` answers a rejected file by throwing all of
   * it away. Permissive, so the version can move without costing anyone their
   * settings.
   */
  schemaVersion: z.number().int().default(1).catch(1),
  /** Appearance mode; the concrete palette comes from lightTheme/darkTheme. */
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  lightTheme: z.string().default('zinc-light'),
  /**
   * Raise the theme's code colours until they meet WCAG AA on the code
   * surface. Off by default: the seven code colours are each theme's upstream
   * palette, and most of those palettes are under AA as published.
   */
  highContrastCode: z.boolean().default(false),
  darkTheme: z.string().default('zinc-dark'),
  general: z
    .object({
      autosave: z.boolean().default(false),
      autosaveDelay: z.number().int().min(250).max(30000).default(1500),
      restoreLastFolder: z.boolean().default(true)
    })
    .prefault({}),
  editor: z
    .object({
      fontSize: z.number().min(8).max(48).default(16),
      fontFamily: z.string().default(''),
      lineHeight: z.number().min(1).max(3).default(1.7),
      tabSize: z.number().int().min(1).max(8).default(2),
      wordWrap: z.boolean().default(true),
      /**
       * Wrapping in code files, separately from prose.
       *
       * Off, because a wrapped line breaks the column alignment that
       * indentation, indent guides and ASCII tables all depend on. Prose wants
       * the opposite, which is why one setting could not serve both.
       */
      wordWrapCode: z.boolean().default(false),
      lineNumbers: z.boolean().default(false),
      highlightActiveLine: z.boolean().default(true),
      /** Editing canvas width: readable column presets, full-bleed, or custom. */
      lineWidth: z.enum(['narrow', 'normal', 'wide', 'full', 'custom']).default('normal'),
      /** Only used when lineWidth is 'custom' (px). */
      customLineWidth: z.number().int().min(400).max(3000).default(900),
      /**
       * The mode a note opens in: 'source' = raw markdown (edit), 'live' =
       * inline rendering while editing (hybrid), 'reading' = fully rendered and
       * read-only (view). The header switch changes one tab, not this; see
       * `core/view-mode`.
       */
      viewMode: z.enum(VIEW_MODES).default('live'),
      /** Keep the caret line vertically centered while typing. */
      typewriter: z.boolean().default(false),
      /** Dim everything except the paragraph being edited. */
      focusMode: z.boolean().default(false),
      /**
       * The scaled-down preview of the whole document beside the scrollbar.
       * On for code, where a file is long enough to get lost in; off for prose,
       * which is read by its headings and has the outline panel for that.
       */
      minimap: z.boolean().default(true),
      /**
       * The minimap, shrunk to the change ruler alone.
       *
       * A second switch rather than turning `minimap` into three values,
       * because the two are decided in different places: `minimap` is a
       * preference set once in Settings, this is what the status bar changes
       * about the file in front of you. `core/minimap-mode.ts` folds them
       * into the one state the editor is built from, and off beats collapsed.
       */
      minimapCollapsed: z.boolean().default(false),
      /** Vertical lines marking indentation depth, in code files. */
      indentGuides: z.boolean().default(true),
      /** Vim keybindings, in prose as well as code. */
      vimMode: z.boolean().default(false)
    })
    .prefault({}),
  markdown: z
    .object({
      /** Render formatting inline (headings, bold, links…) — the orrery signature. */
      livePreview: z.boolean().default(true),
      /** Replace -,*,+ markers with round bullets. */
      fancyBullets: z.boolean().default(true),
      /** Render [ ]/[x] as clickable checkboxes. */
      interactiveCheckboxes: z.boolean().default(true),
      /** Render ![alt](path) and ![[embed]] as inline images. */
      showImages: z.boolean().default(true),
      /** Vault folder pasted and dropped images are filed into. */
      assetFolder: z.string().default('assets'),
      /**
       * Reflow soft-wrapped paragraph lines to fill the canvas width, like a
       * markdown preview — single newlines within a paragraph render as spaces.
       */
      reflowParagraphs: z.boolean().default(true),
      /**
       * Line a table's pipes up when the cursor leaves it.
       *
       * On leaving rather than while typing: rewriting the line under someone's
       * cursor moves the cursor, and a formatter that fights the typist is one
       * people switch off.
       */
      autoFormatTables: z.boolean().default(true)
    })
    .prefault({}),
  /**
   * The vault map.
   *
   * `includeCode` widens it from notes joined by wikilinks to source files
   * joined by imports as well. On by default: a vault with no code in it is
   * unchanged by it, and a vault with code was being drawn with half of itself
   * missing.
   */
  graph: z
    .object({
      includeCode: z.boolean().default(true)
    })
    .prefault({}),
  /** Restored on the next launch so a restart doesn't cost your working set. */
  session: z
    .object({
      openPaths: z.array(z.string()).default([]),
      activePath: z.string().default('')
    })
    .prefault({}),
  /**
   * Named layouts, saved by hand and switched between.
   *
   * By path, not by buffer id: ids last a session, a workspace is meant to last
   * longer. A path that no longer resolves is dropped when it is restored.
   */
  workspaces: z
    .record(
      z.string(),
      z.object({
        openPaths: z.array(z.string()).default([]),
        panePaths: z.array(z.string()).default([]),
        activePath: z.string().default(''),
        focusedPane: z.number().int().min(0).default(0),
        /** Retired panel names degrade here too — see `rightPanel.panel`. */
        sidePanel: sidePanelSchema.nullable().default(null).catch(null),
        /** Column widths as fractions. Absent in workspaces saved before them. */
        paneSizes: z.array(z.number()).default([])
      })
    )
    .prefault({}),
  /**
   * The HTML reader.
   *
   * `runScripts` is the standing answer to the question the reader asks per
   * file: run a local page's own code as soon as it is opened, without asking.
   * Off out of the box, because a page arriving in a folder you cloned or were
   * sent has not earned it, and a first run should behave the way the reader is
   * described as behaving. Turning it on is a decision about your own machine
   * and it is meant to be available.
   *
   * It does not widen anything else. Remote content is still asked for per
   * file, and remote code still never runs, so a page running under this
   * setting has no way off the machine.
   */
  html: z
    .object({
      runScripts: z.boolean().default(false)
    })
    .prefault({}),
  /**
   * HTML pages allowed to run their own code or fetch their remote content.
   *
   * Keyed by absolute path. An entry carries a digest of the page it was about,
   * so the same name holding different bytes is a different document and asks
   * again. `.catch({})` because a trust file that will not parse has to mean
   * "trust nothing", never "keep the last thing that parsed".
   */
  htmlTrust: z.record(z.string(), htmlTrustEntrySchema).prefault({}).catch({}),
  /** Daily notes: one dated note per day, optionally from a template. */
  dailyNotes: z
    .object({
      /** Folder inside the vault; empty means the vault root. */
      folder: z.string().default('Daily'),
      /** Filename date format — the same tokens templates use. */
      format: z.string().default('YYYY-MM-DD'),
      /** Vault-relative path of the template to seed new daily notes with. */
      template: z.string().default('')
    })
    .prefault({}),
  templates: z
    .object({
      /** Folder inside the vault holding template notes. */
      folder: z.string().default('Templates')
    })
    .prefault({}),
  ai: z
    .object({
      provider: z.enum(['none', 'claude', 'ollama', 'openai-compatible']).default('none'),
      /** Claude API key (stored locally in settings.json). */
      apiKey: z.string().default(''),
      model: z.string().default('claude-sonnet-5'),
      ollamaUrl: z.string().default('http://localhost:11434'),
      ollamaModel: z.string().default('llama3.1'),
      /**
       * Any OpenAI-compatible chat endpoint — DeepSeek, Groq, OpenRouter,
       * Together, LM Studio, vLLM. Base URL only; the service appends the
       * `/chat/completions` path.
       */
      compatUrl: z.string().default('https://api.deepseek.com'),
      compatKey: z.string().default(''),
      compatModel: z.string().default('deepseek-chat'),
      /** Use vault embeddings for retrieval instead of keyword search. */
      semanticSearch: z.boolean().default(false),
      /** Ollama embedding model used by reindex/semantic search. */
      embedModel: z.string().default('nomic-embed-text')
    })
    .prefault({}),
  sidebar: z
    .object({
      visible: z.boolean().default(true),
      width: z.number().min(160).max(600).default(260),
      /**
       * Which view the sidebar is showing. Everything about the vault rather
       * than about the note in front of you: its files, a search over them,
       * their changes, and the ones you pinned.
       *
       * Remembered for the same reason the open right-hand panel is — closing
       * the app should not lose which view somebody was working in. `files` by
       * default, which is what the sidebar has always opened on.
       */
      view: z.enum(['files', 'search', 'git', 'bookmarks']).default('files').catch('files'),
      /**
       * Whether the tree lists dotfiles, and whether it lists what git is
       * told to ignore.
       *
       * Both on, because a vault is somebody's own folder and hiding parts of
       * it by default is the app deciding what is in there. A `.gitignore`, a
       * `.github` directory and a generated `dist` are all things people open;
       * a tree that silently omits them is one you cannot trust to be the
       * folder. They are a click apart when the noise is not wanted.
       */
      showHidden: z.boolean().default(true),
      showIgnored: z.boolean().default(true)
    })
    .prefault({}),
  diff: z
    .object({
      /**
       * The left column's share of a side-by-side diff.
       *
       * A fraction rather than a width: the diff is opened in whatever space
       * the panes, the sidebar and the window happen to leave it, and none of
       * those should change the proportions somebody chose. The bounds are the
       * same twelve percent a pane divider stops at, so a column cannot be
       * dragged down to a sliver that has to be hunted for afterwards.
       */
      split: z.number().min(0.12).max(0.88).default(0.5)
    })
    .prefault({}),
  rightPanel: z
    .object({
      width: z.number().min(220).max(720).default(300),
      /**
       * Which side panel is open, or null for none. Remembered so closing it
       * sticks.
       *
       * Closed on a first run. The outline was the default, on the reasoning
       * that a note's own structure is the most useful thing to see beside it,
       * and that is true of a note you have already written: a first run has
       * an empty vault, so what it actually showed was three hundred pixels of
       * empty panel taking a quarter of the window before anyone had typed
       * anything. The rail is still there and every panel is one click from
       * it, which is the part that makes closing it cheap.
       *
       * `.catch(null)` because this field is a name that has been retired
       * before: `'git'` was one of these until source control moved to the left
       * sidebar. A whole document must not fail over a panel name, so an
       * unknown one reads as "no panel open".
       */
      panel: sidePanelSchema.nullable().default(null).catch(null)
    })
    .prefault({}),
  /** Source control: how the panel presents the files a change touches. */
  git: z
    .object({
      /**
       * Flat paths, or folded into folders.
       *
       * `list` by default because it is what the panel has always shown, and a
       * view mode is not the sort of thing that should change under someone on
       * an upgrade. Settings written before this field parse to it anyway.
       */
      fileViewMode: z.enum(['list', 'tree']).default('list'),
      /**
       * Which of the panel's sections are open. Independent, and all open by
       * default: they were an accordion, so seeing what changed meant hiding
       * the history it was about to join. Staged Changes only shows when
       * something is staged; this is whether it is open when it does.
       */
      sections: z
        .object({
          staged: z.boolean().default(true),
          changes: z.boolean().default(true),
          graph: z.boolean().default(true)
        })
        .prefault({})
    })
    .prefault({}),
  /**
   * Model Context Protocol: the servers Orrery talks to, and what they may do.
   *
   * Permissions are remembered per tool per server. They live here rather than
   * beside the server so that removing a server and adding it back does not
   * quietly restore what it was once allowed to do — `forgetServer` clears them
   * on removal, deliberately and visibly.
   */
  mcp: z
    .object({
      servers: z.array(mcpServerSchema).default([]),
      permissions: z
        .object({
          remembered: z.record(z.string(), z.enum(['allow', 'deny'])).default({})
        })
        .prefault({}),
      /** Tools switched off by the user, by `serverId/toolName`. */
      disabledTools: z.array(z.string()).default([]),
      /** How long to wait for a server before giving up on one call. */
      timeoutMs: z.number().int().min(1000).max(300_000).default(30_000),
      /** A tool result longer than this is trimmed before a model sees it. */
      maxResultChars: z.number().int().min(500).max(200_000).default(20_000),
      /**
       * Orrery's own MCP server: the vault, offered to other clients.
       *
       * Off by default, and writing is off inside that: turning the whole
       * thing on should not also hand an agent a pen.
       */
      host: z
        .object({
          enabled: z.boolean().default(false),
          /** 0 asks the operating system for a free one. */
          port: z.number().int().min(0).max(65_535).default(7373),
          /** Generated the first time the server starts; regenerable by hand. */
          token: z.string().default(''),
          allowWrites: z.boolean().default(false),
          /** Tools not offered, by name. */
          disabledTools: z.array(z.string()).default([])
        })
        .prefault({})
    })
    .prefault({}),
  window: z
    .object({
      width: z.number().default(1200),
      height: z.number().default(800),
      x: z.number().optional(),
      y: z.number().optional(),
      /**
       * The active theme's background, remembered by the renderer.
       *
       * A window is created before anything has rendered in it, and it is
       * painted with whatever colour it was given. A fixed dark grey means a
       * light-theme user watches a dark rectangle appear and then turn white,
       * which reads as the app struggling rather than starting.
       */
      background: z.string().default('#1e1e1e')
    })
    .prefault({}),
  /**
   * Interface zoom, in Chromium's steps of 1.2x, as `Ctrl +` and `Ctrl -` set
   * it. Everything scales together, the way it does in a browser and in the
   * editors people come here from, and it is remembered across a restart.
   */
  zoomLevel: z.number().min(-5).max(5).default(0),
  /** Accelerator overrides by command id (e.g. "file.save": "CmdOrCtrl+S"). */
  keybindings: z.record(z.string(), z.string()).default({}),
  /** Files pinned by the user, newest first. Absolute paths. */
  bookmarks: z.array(z.string()).default([]),
  /** Commands run from the palette, newest first, so it can offer them again. */
  recentCommands: z.array(z.string()).default([]),
  recentFiles: z.array(z.string()).default([]),
  recentFolders: z.array(z.string()).default([]),
  lastOpenedFolder: z.string().nullable().default(null)
})

export type Settings = z.infer<typeof settingsSchema>

export const defaultSettings: Settings = settingsSchema.parse({})
