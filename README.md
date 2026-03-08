# LiveMD

A lightweight, open-source **HackMD-style** markdown editor that runs entirely in your browser. No backend, no database — just fast markdown editing with live preview, Mermaid diagram support, and export to PDF/DOCX.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Features

### Core

- **Split-view editor** — write markdown on the left, see live preview on the right
- **Mermaid diagrams** — fenced `mermaid` code blocks render as SVG flowcharts, sequence diagrams, etc.
- **GitHub-flavored markdown** — tables, code blocks, blockquotes, images, links, task lists
- **Export to PDF** — full-page capture including diagrams and images (A4 format)
- **Export to DOCX** — Word-compatible export with diagrams converted to images

### File Management

- **Local storage** — files auto-save in your browser's localStorage
- **Open .md files** — import from your file system (supports multi-file select)
- **Save .md files** — download current file to disk
- **Drag & drop** — drop any `.md`, `.markdown`, or `.txt` file onto the editor
- **Import from URL** — paste a link to any markdown file (GitHub, GitLab, raw URLs)
- **URL query param** — open the app with `?url=https://...` to auto-load a remote file
- **File sidebar** — create, rename, delete, switch between files

### Quality of Life

- **Keyboard shortcuts**
  - `Ctrl+S` — save .md to disk
  - `Ctrl+O` — open file from disk
  - `Ctrl+U` — import from URL
  - `Ctrl+Shift+P` — export PDF
  - `Ctrl+Shift+D` — export DOCX
- **Word & character count** — shown in the status bar
- **Toast notifications** — feedback for save/import/export actions
- **Responsive** — stacks vertically on mobile screens

## Quick Start

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build
```

Open `http://localhost:5173` in your browser.

### Import from URL

You can load any markdown file by URL:

- **Via the UI:** Click the `URL` button in the toolbar (or press `Ctrl+U`), paste a link, and click Import
- **Via query param:** `http://localhost:5173/?url=https://raw.githubusercontent.com/user/repo/main/README.md`

Supported URL formats:
- GitHub blob URLs → auto-converted to raw (e.g., `github.com/user/repo/blob/main/file.md`)
- GitLab blob URLs → auto-converted to raw
- Any direct raw URL to a `.md` file

## Tech Stack

| Component       | Library                  |
|-----------------|--------------------------|
| Framework       | React 18 + TypeScript    |
| Build tool      | Vite                     |
| Markdown render | markdown-it              |
| Diagrams        | mermaid                  |
| PDF export      | html2pdf.js              |
| DOCX export     | html-docx-js-typescript  |

Zero backend dependencies. Everything runs client-side.

## Project Structure

```
md-preview-app/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx          # Entry point
    ├── App.tsx           # Single component — all logic
    ├── App.css           # All styles
    └── vite-env.d.ts     # Type declarations
```

## Roadmap / Future Work

### High Priority

- [ ] **Google Drive integration** (client-side) — connect to a Google Drive folder, read/write .md files directly. Uses Google's JavaScript SDK with OAuth2 — no backend needed. Requires a Google Cloud project with Drive API enabled.
- [ ] **Share via link** — generate a shareable URL that encodes the markdown content (base64 or URL hash) so others can view/edit without a backend
- [ ] **Preview-only mode** — a read-only view mode for shared documents (hide editor, show full-width preview)

### Medium Priority

- [ ] **OneDrive / Dropbox integration** — similar client-side approach using their JavaScript SDKs
- [ ] **Multiple export formats** — HTML export, Markdown with front-matter
- [ ] **Print-friendly CSS** — optimized `@media print` styles
- [ ] **Table of contents** — auto-generated from headings, shown in sidebar or preview
- [ ] **Search & replace** — find/replace in the editor textarea
- [ ] **Editor themes** — light mode for the editor panel
- [ ] **Syntax highlighting** — upgrade editor to CodeMirror for syntax-highlighted markdown editing

### Lower Priority

- [ ] **Collaborative editing** — using WebRTC or CRDTs (would need a signaling server)
- [ ] **Version history** — track changes over time with diff view
- [ ] **Custom CSS** — let users inject custom styles for preview
- [ ] **Plugin system** — support additional markdown-it plugins (footnotes, math/KaTeX, emoji)
- [ ] **PWA support** — installable progressive web app with offline support
- [ ] **i18n** — multi-language UI support

### Google Drive Setup (when implemented)

The Google Drive integration will work entirely client-side:

1. Create a Google Cloud project at [console.cloud.google.com](https://console.cloud.google.com)
2. Enable the Google Drive API
3. Create OAuth 2.0 credentials (Web application type)
4. Add your domain to authorized origins
5. Set the client ID in the app's settings

No backend or server-side code required — the browser handles OAuth directly.

## Contributing

This is an open-source project. Contributions welcome!

1. Fork the repo
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT
