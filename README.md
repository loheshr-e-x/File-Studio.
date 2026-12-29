# Universal Local File Editor

[![Preact](https://img.shields.io/badge/Preact-673AB8?logo=preact&logoColor=white)](https://preactjs.com/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-enabled-654FF0?logo=webassembly&logoColor=white)](https://webassembly.org/)
[![Offline PWA](https://img.shields.io/badge/PWA-offline--capable-5A0FC8?logo=pwa&logoColor=white)](https://developer.mozilla.org/docs/Web/Progressive_web_apps)
[![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub%20Pages-222?logo=github&logoColor=white)](https://pages.github.com/)

A local-first browser workspace for opening, editing, and presenting files without uploading them to an application server. File Studio uses Preact and Signals for a multi-tab interface, with dedicated viewers and editors selected by file type.

## Screenshots

### Empty workspace

![File Studio empty workspace](./docs/screenshots/workspace-empty.png)

### Active editor

![File Studio with two open tabs and the Monaco editor](./docs/screenshots/editor-active.png)

### Present and annotate

![Fullscreen Present mode with the annotation toolbar](./docs/screenshots/present-annotate.png)

## Supported formats

| File types | Engine | What it does |
| --- | --- | --- |
| `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.odt`, `.ods`, `.odp`, `.rtf` | ZetaOffice / LibreOffice WebAssembly | Opens Office documents in the shared Office runtime. The runtime starts with the app and is reused by Office tabs. |
| `.js`, `.jsx`, `.ts`, `.tsx`, `.json`, `.md`, `.txt`, `.csv`, `.html`, `.css`, `.py`, `.log` | Monaco Editor | Syntax-aware editing for regular text files. Files larger than 15 MiB switch to 64 KiB text windows so the full file is not decoded into memory at once. |
| `.pdf` | PDF.js + pdf-lib | Renders pages and supports rotating, deleting, and stamping text on pages. |
| `.mp4`, `.webm`, `.mkv`, `.mp3`, `.wav`, `.ogg`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg` | HTML5 media + FFmpeg.wasm | Previews browser-supported media and images. Audio/video files can be trimmed and exported with FFmpeg.wasm. Playback depends on browser codec support. |
| `.zip`, `.jar`, `.epub`, `.apk` or ZIP-signature files | JSZip | Lists archive entries, extracts files, and adds files to an archive. |
| Other extensions / unknown binaries | Windowed hex editor | Reads 512-byte pages and supports byte patching through the File System Access API where available. |

Large text files are paged in 64 KiB slices above the 15 MiB threshold. Other engines have their own memory requirements; in particular, PDF parsing, archive editing, and FFmpeg processing may load substantial data into memory.

## Features

- **Local file handling:** File contents are processed in the browser and are not uploaded to an app backend. Supported browsers can use the File System Access API for direct saves; iOS and other fallback browsers use the native file picker and save through the browser download or share sheet when available. In the fallback browser path, in-place binary patching is unavailable.
- **Keep-alive and session restore:** Open engine views remain mounted while inactive tabs are hidden. Open tabs are saved in browser-local IndexedDB and restored on the next visit. Native file handles are retained where supported; fallback file contents are persisted up to 250 MiB. Larger fallback files are not stored, to avoid exhausting browser storage.
- **Present & Annotate:** Enter native fullscreen where supported, with a fixed viewport fallback on iOS and other browsers without fullscreen support. The floating toolbar includes interaction, pen, highlighter, eraser, colors, stroke sizes, clearing, and PNG export; it scrolls horizontally on narrow screens and stays above device safe areas. Finger and Apple Pencil strokes are supported.
- **Touch navigation:** Swipe left/right to navigate content in tabs that provide Previous/Next actions. In Present mode, swipes navigate while **Interact** is selected; in normal viewing, code and hex editors are excluded so horizontal editing gestures remain available.
- **Mobile workspace:** The layout uses dynamic viewport sizing, scrollable tab and action strips, and touch-sized controls. Tapping the Qt canvas focuses Office documents.
- **Offline-capable PWA:** A service worker caches successful GET responses and the app shell. Cached assets can be reused offline; the first visit and assets not yet cached require a network connection. The worker also adds COOP/COEP isolation headers needed by WebAssembly workloads.
- **Responsive workspace:** Browse open files in the explorer, switch between tabs, search open tabs by name, and choose a light or dark theme.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl` / `⌘` + `K` or `O` | Open a local file |
| `Ctrl` / `⌘` + `S` | Run the active tab's save, patch, or export action when available |
| `Alt` + `W` | Close the active tab |
| `Ctrl` / `⌘` + `Shift` + `W` | Close the active tab |
| `ArrowLeft` / `ArrowRight` | Previous / next item in Present mode, when the active tab supports navigation |

## Local development

Use Node.js 20 and npm:

```bash
npm ci
npm run dev
```

Vite prints the local development URL after startup. To create and preview a production build:

```bash
npm run build
npm run preview
```

The app is a static client-side application. Office and FFmpeg WebAssembly assets may need to be fetched the first time they are used; cached app assets and runtime files improve subsequent offline availability.

## GitHub Pages deployment

The repository includes [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml), which runs `npm ci`, builds the app, and publishes `dist` to GitHub Pages when a commit is pushed to `main`.

1. In the repository settings, open **Pages** and select **GitHub Actions** as the build and deployment source.
2. Push or merge a commit to `main`.
3. Follow the **Deploy to GitHub Pages** workflow in the **Actions** tab and open the published Pages URL when it succeeds.

Vite is configured with a relative asset base so the built app can be served from a GitHub Pages project subpath.
