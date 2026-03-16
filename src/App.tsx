import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import MarkdownIt from "markdown-it";
import mermaid from "mermaid";
import "./App.css";

// ── markdown-it with mermaid fence ──────────────────────────────
const md = MarkdownIt({ html: true, linkify: true, typographer: true });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const origFence = md.renderer.rules.fence;
md.renderer.rules.fence = function (tokens, idx, options, env, self) {
  const token = tokens[idx];
  if (token.info.trim().toLowerCase() === "mermaid") {
    return `<div class="mermaid">${token.content}</div>`;
  }
  if (origFence) return origFence(tokens, idx, options, env, self);
  const info = token.info ? md.utils.escapeHtml(token.info.trim()) : "";
  const langClass = info ? ` class="language-${info}"` : "";
  return `<pre><code${langClass}>${md.utils.escapeHtml(token.content)}</code></pre>\n`;
};

// ── mermaid init (theme set dynamically in component) ───────────
mermaid.initialize({
  startOnLoad: false,
  theme: "default",
  securityLevel: "loose",
});

// ── theme persistence ───────────────────────────────────────────
const THEME_KEY = "md-editor-theme";
type Theme = "dark" | "light";

// ── CORS proxy for fetching external URLs ───────────────────────
const CORS_PROXIES = [
  (url: string) => url, // direct first
  (url: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
];

function normalizeRawUrl(url: string): string {
  // GitHub: convert blob URL to raw
  const ghMatch = url.match(
    /github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)/
  );
  if (ghMatch) {
    return `https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/${ghMatch[3]}`;
  }
  // GitLab: convert blob to raw
  const glMatch = url.match(
    /gitlab\.com\/(.+)\/-\/blob\/(.+)/
  );
  if (glMatch) {
    return `https://gitlab.com/${glMatch[1]}/-/raw/${glMatch[2]}`;
  }
  return url;
}

async function fetchMarkdownFromUrl(url: string): Promise<string> {
  const normalized = normalizeRawUrl(url.trim());

  for (const proxy of CORS_PROXIES) {
    try {
      const res = await fetch(proxy(normalized));
      if (!res.ok) continue;
      const text = await res.text();
      if (text && text.length > 0) return text;
    } catch {
      continue;
    }
  }
  throw new Error("Could not fetch the URL. Check that it's a valid markdown file URL.");
}

// ── local storage helpers ───────────────────────────────────────
const STORAGE_KEY = "md-editor-files";
const ACTIVE_KEY = "md-editor-active";

interface FileEntry {
  name: string;
  content: string;
  updatedAt: number;
}

function loadFiles(): FileEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveFiles(files: FileEntry[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(files));
}

function loadActiveFile(): string {
  return localStorage.getItem(ACTIVE_KEY) || "";
}

function saveActiveFile(name: string) {
  localStorage.setItem(ACTIVE_KEY, name);
}

// ── sample markdown ─────────────────────────────────────────────
const SAMPLE = `# Welcome to LiveMD

A simple **HackMD-style** editor with live preview, Mermaid diagrams, and export.

## Features

- **Live preview** as you type
- **Mermaid diagrams** rendered inline
- **Images** supported via standard markdown
- **Export** to PDF or DOCX
- **Import from URL** \u2014 paste any .md link (GitHub, GitLab, raw URLs)
- **Drag & drop** .md files onto the editor
- **Local files** saved in your browser
- **Keyboard shortcuts** \u2014 Ctrl+S, Ctrl+Shift+P, Ctrl+Shift+D

## Mermaid Diagram Example

\`\`\`mermaid
flowchart TD
    A[Write Markdown] --> B[Live Preview]
    B --> C{Looks good?}
    C -->|Yes| D[Export PDF / DOCX]
    C -->|No| A
\`\`\`

## Table Example

| Feature     | Status |
|-------------|--------|
| Markdown    | Done   |
| Mermaid     | Done   |
| PDF Export  | Done   |
| DOCX Export | Done   |
| URL Import  | Done   |
| Drag & Drop | Done   |

## Code Block

\`\`\`javascript
function greet(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

## Image Example

![Placeholder](https://via.placeholder.com/400x200?text=Markdown+Editor)

> **Tip:** Your files are saved automatically in your browser's local storage.
`;

// ── SVG to PNG conversion (for DOCX export) ────────────────────
async function svgToPng(svgEl: SVGElement): Promise<string> {
  const svgData = new XMLSerializer().serializeToString(svgEl);
  const svgBlob = new Blob([svgData], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth * 2;
      canvas.height = img.naturalHeight * 2;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = reject;
    img.src = url;
  });
}

// ── word/char count ─────────────────────────────────────────────
function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

// ── App ─────────────────────────────────────────────────────────
export default function App() {
  const [files, setFiles] = useState<FileEntry[]>(loadFiles);
  const [activeFileName, setActiveFileName] = useState<string>(() => {
    const saved = loadActiveFile();
    const existing = loadFiles();
    if (saved && existing.some((f) => f.name === saved)) return saved;
    return existing.length > 0 ? existing[0].name : "";
  });
  const [content, setContent] = useState("");
  const [showSidebar, setShowSidebar] = useState(false);
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState("");
  const [toast, setToast] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [viewMode, setViewMode] = useState<"split" | "edit" | "preview">("split");
  const [theme, setTheme] = useState<Theme>(() => {
    return (localStorage.getItem(THEME_KEY) as Theme) || "dark";
  });
  const previewRef = useRef<HTMLDivElement>(null);
  const mermaidCounter = useRef(0);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }, []);

  // ── Toast helper ──────────────────────────────────────────
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }, []);

  // ── Add file helper ───────────────────────────────────────
  const addFile = useCallback(
    (name: string, text: string) => {
      const currentFiles = loadFiles();
      let finalName = name;
      if (currentFiles.some((f) => f.name === finalName)) {
        finalName = `${Date.now()}-${finalName}`;
      }
      const entry: FileEntry = {
        name: finalName,
        content: text,
        updatedAt: Date.now(),
      };
      const updated = [entry, ...currentFiles];
      setFiles(updated);
      saveFiles(updated);
      setActiveFileName(finalName);
      setContent(text);
      saveActiveFile(finalName);
    },
    []
  );

  // Load content when active file changes
  useEffect(() => {
    if (activeFileName) {
      const file = files.find((f) => f.name === activeFileName);
      if (file) setContent(file.content);
    }
  }, [activeFileName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Create a default file on first load
  useEffect(() => {
    if (files.length === 0) {
      const entry: FileEntry = {
        name: "Welcome.md",
        content: SAMPLE,
        updatedAt: Date.now(),
      };
      setFiles([entry]);
      setActiveFileName(entry.name);
      setContent(entry.content);
      saveFiles([entry]);
      saveActiveFile(entry.name);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load markdown from ?url= query param on startup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get("url");
    if (!urlParam) return;

    fetchMarkdownFromUrl(urlParam).then(
      (text) => {
        const name = urlParam.split("/").pop() || "imported.md";
        addFile(name.endsWith(".md") ? name : `${name}.md`, text);
        showToast(`Loaded from URL: ${name}`);
        window.history.replaceState({}, "", window.location.pathname);
      },
      () => showToast("Failed to load markdown from URL parameter")
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save content changes
  useEffect(() => {
    if (!activeFileName) return;
    const updated = files.map((f) =>
      f.name === activeFileName
        ? { ...f, content, updatedAt: Date.now() }
        : f
    );
    setFiles(updated);
    saveFiles(updated);
    saveActiveFile(activeFileName);
  }, [content, activeFileName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync theme to mermaid + localStorage
  const prevHtmlRef = useRef("");
  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    mermaid.initialize({
      startOnLoad: false,
      theme: theme === "dark" ? "dark" : "default",
      securityLevel: "loose",
    });
    prevHtmlRef.current = "";
  }, [theme]);

  // Render markdown to HTML
  const html = useMemo(() => md.render(content), [content]);
  useEffect(() => {
    if (!previewRef.current || html === prevHtmlRef.current) return;
    prevHtmlRef.current = html;
    previewRef.current.innerHTML = html;

    const mermaidDivs =
      previewRef.current.querySelectorAll<HTMLElement>("div.mermaid");
    if (mermaidDivs.length === 0) return;

    mermaidDivs.forEach(async (div, i) => {
      const code = div.textContent?.trim();
      if (!code) return;
      try {
        mermaidCounter.current += 1;
        const id = `mmd-${mermaidCounter.current}-${i}`;
        const { svg } = await mermaid.render(id, code);
        div.innerHTML = svg;
      } catch {
        div.innerHTML = `<pre style="color:#c44; white-space:pre-wrap">${code}</pre>`;
      }
    });
  }, [html, theme]);

  // ── Keyboard shortcuts ────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "s") {
        e.preventDefault();
        saveToDisk();
        showToast("Saved to disk");
      }
      if (mod && e.shiftKey && e.key === "P") {
        e.preventDefault();
        exportPdf();
      }
      if (mod && e.shiftKey && e.key === "D") {
        e.preventDefault();
        exportDocx();
      }
      if (mod && e.key === "o") {
        e.preventDefault();
        openFromDisk();
      }
      if (mod && e.key === "u") {
        e.preventDefault();
        setShowUrlModal(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  // ── Drag and drop ─────────────────────────────────────────
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      const droppedFiles = Array.from(e.dataTransfer.files);
      const mdFile = droppedFiles.find(
        (f) =>
          f.name.endsWith(".md") ||
          f.name.endsWith(".markdown") ||
          f.name.endsWith(".txt") ||
          f.type === "text/markdown" ||
          f.type === "text/plain"
      );

      if (!mdFile) {
        showToast("Drop a .md, .markdown, or .txt file");
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        addFile(mdFile.name, reader.result as string);
        showToast(`Imported: ${mdFile.name}`);
      };
      reader.readAsText(mdFile);
    },
    [addFile, showToast]
  );

  // ── File management ─────────────────────────────────────────
  const createFile = useCallback(() => {
    const baseName = "Untitled";
    let name = `${baseName}.md`;
    let i = 1;
    while (files.some((f) => f.name === name)) {
      name = `${baseName}-${i}.md`;
      i++;
    }
    const entry: FileEntry = { name, content: "", updatedAt: Date.now() };
    const updated = [entry, ...files];
    setFiles(updated);
    saveFiles(updated);
    setActiveFileName(name);
    setContent("");
    saveActiveFile(name);
  }, [files]);

  const deleteFile = useCallback(
    (name: string) => {
      if (!confirm(`Delete "${name}"?`)) return;
      const updated = files.filter((f) => f.name !== name);
      setFiles(updated);
      saveFiles(updated);
      if (activeFileName === name) {
        const next = updated[0];
        if (next) {
          setActiveFileName(next.name);
          setContent(next.content);
          saveActiveFile(next.name);
        } else {
          setActiveFileName("");
          setContent("");
        }
      }
    },
    [files, activeFileName]
  );

  const renameFile = useCallback(
    (oldName: string) => {
      const newName = prompt("Rename file:", oldName);
      if (!newName || newName === oldName) return;
      const finalName = newName.endsWith(".md") ? newName : `${newName}.md`;
      if (files.some((f) => f.name === finalName)) {
        alert("A file with that name already exists.");
        return;
      }
      const updated = files.map((f) =>
        f.name === oldName ? { ...f, name: finalName } : f
      );
      setFiles(updated);
      saveFiles(updated);
      if (activeFileName === oldName) {
        setActiveFileName(finalName);
        saveActiveFile(finalName);
      }
    },
    [files, activeFileName]
  );

  const openFromDisk = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".md,.markdown,.txt";
    input.multiple = true;
    input.onchange = () => {
      const selectedFiles = Array.from(input.files || []);
      selectedFiles.forEach((file) => {
        const reader = new FileReader();
        reader.onload = () => {
          addFile(file.name, reader.result as string);
          showToast(`Opened: ${file.name}`);
        };
        reader.readAsText(file);
      });
    };
    input.click();
  }, [addFile, showToast]);

  const saveToDisk = useCallback(() => {
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFileName || "document.md";
    a.click();
    URL.revokeObjectURL(url);
  }, [content, activeFileName]);

  // ── Import from URL ───────────────────────────────────────
  const importFromUrl = useCallback(async () => {
    if (!urlInput.trim()) return;
    setUrlLoading(true);
    setUrlError("");
    try {
      const text = await fetchMarkdownFromUrl(urlInput);
      const name = urlInput.split("/").pop() || "imported.md";
      addFile(name.endsWith(".md") ? name : `${name}.md`, text);
      setShowUrlModal(false);
      setUrlInput("");
      showToast(`Imported from URL: ${name}`);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : "Failed to fetch URL");
    } finally {
      setUrlLoading(false);
    }
  }, [urlInput, addFile, showToast]);

  // ── Export ──────────────────────────────────────────────────
  const exportPdf = useCallback(async () => {
    if (!previewRef.current) return;
    const html2pdf = (await import("html2pdf.js")).default;

    const clone = previewRef.current.cloneNode(true) as HTMLElement;
    clone.classList.add("pdf-export");
    clone.style.width = "210mm";
    clone.style.padding = "15mm";
    clone.style.background = "white";
    clone.style.color = "#1a1a1a";
    document.body.appendChild(clone);

    await html2pdf()
      .set({
        margin: 10,
        filename: activeFileName.replace(/\.md$/, ".pdf") || "document.pdf",
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: {
          mode: ["avoid-all", "css"],
          avoid: ["h1", "h2", "h3", "h4", "h5", "h6", "p", "pre", "blockquote", "table", "ul", "ol", ".mermaid"],
        },
      })
      .from(clone)
      .save();

    document.body.removeChild(clone);
    showToast("PDF exported");
  }, [activeFileName, showToast]);

  const exportDocx = useCallback(async () => {
    if (!previewRef.current) return;
    const { asBlob } = await import("html-docx-js-typescript");

    const clone = previewRef.current.cloneNode(true) as HTMLElement;

    const svgs = clone.querySelectorAll("svg");
    for (const svg of svgs) {
      try {
        const pngData = await svgToPng(svg as unknown as SVGElement);
        const img = document.createElement("img");
        img.src = pngData;
        img.style.maxWidth = "100%";
        svg.parentNode?.replaceChild(img, svg);
      } catch {
        /* skip */
      }
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html><head><meta charset="utf-8">
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.6; color: #333; }
        h1 { font-size: 22pt; margin-top: 12pt; }
        h2 { font-size: 18pt; margin-top: 10pt; }
        h3 { font-size: 14pt; margin-top: 8pt; }
        code { font-family: Consolas, monospace; background: #f4f4f4; padding: 2px 4px; }
        pre { background: #f4f4f4; padding: 8pt; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border: 1px solid #ddd; padding: 6pt 8pt; text-align: left; }
        th { background: #f0f0f0; }
        blockquote { border-left: 3pt solid #ddd; padding-left: 10pt; color: #666; }
        img { max-width: 100%; }
      </style></head><body>${clone.innerHTML}</body></html>`;

    const blob = (await asBlob(htmlContent)) as Blob;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFileName.replace(/\.md$/, ".docx") || "document.docx";
    a.click();
    URL.revokeObjectURL(url);
    showToast("DOCX exported");
  }, [activeFileName, showToast]);

  // ── Computed ────────────────────────────────────────────────
  const wordCount = useMemo(() => countWords(content), [content]);
  const charCount = content.length;

  // ── Render ─────────────────────────────────────────────────
  return (
    <div
      className={`app ${isDragOver ? "drag-over" : ""}`}
      data-theme={theme}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {isDragOver && (
        <div className="drag-overlay">
          <div className="drag-overlay-content">Drop .md file here</div>
        </div>
      )}

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}

      {/* URL Import Modal */}
      {showUrlModal && (
        <div className="modal-backdrop" onClick={() => setShowUrlModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>Import from URL</span>
              <button
                className="btn-tiny"
                onClick={() => setShowUrlModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p className="modal-hint">
                Paste a link to any .md file. Supports GitHub, GitLab, and raw
                URLs. Ctrl+U to open this dialog.
              </p>
              <input
                type="url"
                className="url-input"
                placeholder="https://github.com/user/repo/blob/main/README.md"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && importFromUrl()}
                autoFocus
              />
              {urlError && <p className="url-error">{urlError}</p>}
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-ghost"
                onClick={() => setShowUrlModal(false)}
              >
                Cancel
              </button>
              <button
                className={`btn btn-primary ${urlLoading ? "btn-loading" : ""}`}
                onClick={importFromUrl}
                disabled={urlLoading || !urlInput.trim()}
              >
                {urlLoading ? "Loading..." : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="toolbar">
        <div className="toolbar-left">
          <button
            className="btn btn-icon"
            onClick={() => setShowSidebar(!showSidebar)}
            title="Files (sidebar)"
          >
            ☰
          </button>
          <span className="toolbar-title">
            {activeFileName || "LiveMD"}
          </span>
        </div>
        <div className="toolbar-center">
          <div className="view-toggle">
            <button
              className={`btn btn-toggle ${viewMode === "edit" ? "active" : ""}`}
              onClick={() => setViewMode("edit")}
              title="Editor only"
            >
              Edit
            </button>
            <button
              className={`btn btn-toggle ${viewMode === "split" ? "active" : ""}`}
              onClick={() => setViewMode("split")}
              title="Split view"
            >
              Split
            </button>
            <button
              className={`btn btn-toggle ${viewMode === "preview" ? "active" : ""}`}
              onClick={() => setViewMode("preview")}
              title="Preview only"
            >
              Preview
            </button>
          </div>
        </div>
        <div className="toolbar-right">
          <button
            className="btn-theme"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => setShowUrlModal(true)}
            title="Import from URL (Ctrl+U)"
          >
            URL
          </button>
          <button
            className="btn btn-ghost"
            onClick={openFromDisk}
            title="Open file (Ctrl+O)"
          >
            Open
          </button>
          <button
            className="btn btn-ghost"
            onClick={saveToDisk}
            title="Save to disk (Ctrl+S)"
          >
            Save
          </button>
          <button
            className="btn btn-primary"
            onClick={exportPdf}
            title="Export PDF (Ctrl+Shift+P)"
          >
            PDF
          </button>
          <button
            className="btn btn-primary"
            onClick={exportDocx}
            title="Export DOCX (Ctrl+Shift+D)"
          >
            DOCX
          </button>
        </div>
      </div>

      <div className="main-area">
        {/* Sidebar overlay */}
        {showSidebar && (
          <div
            className="sidebar-overlay"
            onClick={() => setShowSidebar(false)}
          />
        )}

        {/* Sidebar */}
        <div className={`sidebar ${showSidebar ? "open" : ""}`}>
          <div className="sidebar-header">
            <span>Files</span>
            <button className="btn btn-sm" onClick={createFile}>
              + New
            </button>
          </div>
          <div className="file-list">
            {files.map((f) => (
              <div
                key={f.name}
                className={`file-item ${f.name === activeFileName ? "active" : ""}`}
                onClick={() => {
                  setActiveFileName(f.name);
                  setContent(f.content);
                  saveActiveFile(f.name);
                }}
              >
                <span className="file-name">{f.name}</span>
                <span className="file-actions">
                  <button
                    className="btn-tiny"
                    onClick={(e) => {
                      e.stopPropagation();
                      renameFile(f.name);
                    }}
                    title="Rename"
                  >
                    ✎
                  </button>
                  <button
                    className="btn-tiny"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFile(f.name);
                    }}
                    title="Delete"
                  >
                    ✕
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Editor + Preview */}
        <div className={`split mode-${viewMode}`}>
          <div className={`editor-pane ${viewMode === "preview" ? "hidden" : ""}`}>
            <textarea
              ref={editorRef}
              className="editor"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your markdown here..."
              spellCheck={false}
            />
          </div>
          <div className={`preview-pane ${viewMode === "edit" ? "hidden" : ""}`}>
            <div ref={previewRef} className="preview markdown-body" />
          </div>
        </div>
      </div>

      {/* Status bar */}
      <div className="status-bar">
        <span>{wordCount} words &middot; {charCount} chars</span>
        <span className="status-shortcuts">
          Ctrl+S save &middot; Ctrl+U url &middot; Ctrl+Shift+P pdf
        </span>
      </div>
    </div>
  );
}
