(() => {
  const STORAGE_KEY = "markcraft_notes_v1";
  const THEME_KEY = "markcraft_theme_v1";

  const WELCOME_MD = `# Welcome to MarkCraft

A clean, distraction-free **Markdown Editor & Live Previewer**.

## Features at a glance
- Real-time preview with **zero external libraries**
- Safe HTML rendering with fenced code block copy buttons
- Multiple notes auto-saved in \`localStorage\`
- Export as **.md**, **.html**, or print to PDF

## Task Checklist
- [x] Create your first note
- [ ] Try inserting a table from the toolbar
- [ ] Export this note as HTML

## Sample Code
\`\`\`js
function greet(name) {
  return \`Hello, \${name}! Welcome to MarkCraft.\`;
}

console.log(greet("Developer"));
\`\`\`

> Tip: Use the toolbar above for quick Markdown formatting.

| Shortcut / Action | Description |
| :--- | :--- |
| Copy HTML | Copies rendered HTML output |
| .md / .html | Downloads the active note |
| Print | Opens clean print / PDF layout |
`;

  let notes = loadNotes();
  let activeId = notes[0]?.id || null;
  let searchTerm = "";
  let toastTimer = null;

  const els = {
    sidebar: document.getElementById("sidebar"),
    sidebarToggle: document.getElementById("sidebarToggle"),
    newNoteBtn: document.getElementById("newNoteBtn"),
    searchInput: document.getElementById("searchInput"),
    noteList: document.getElementById("noteList"),
    noteTitleInput: document.getElementById("noteTitleInput"),
    editorInput: document.getElementById("editorInput"),
    previewOutput: document.getElementById("previewOutput"),
    saveStatus: document.getElementById("saveStatus"),
    wordCount: document.getElementById("wordCount"),
    charCount: document.getElementById("charCount"),
    readTime: document.getElementById("readTime"),
    copyHtmlBtn: document.getElementById("copyHtmlBtn"),
    exportMdBtn: document.getElementById("exportMdBtn"),
    exportHtmlBtn: document.getElementById("exportHtmlBtn"),
    printBtn: document.getElementById("printBtn"),
    themeToggle: document.getElementById("themeToggle"),
    splitPane: document.querySelector(".split-pane"),
    mobileTabs: Array.from(document.querySelectorAll(".mobile-tab")),
    toolbarButtons: Array.from(document.querySelectorAll(".toolbar button")),
    toast: document.getElementById("toast"),
  };

  function makeId() {
    return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {
      // Fallback to default note
    }
    return [
      {
        id: makeId(),
        title: "Welcome to MarkCraft",
        content: WELCOME_MD,
        updatedAt: Date.now(),
      },
    ];
  }

  function saveNotes() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    els.saveStatus.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }

  function getActiveNote() {
    return notes.find((n) => n.id === activeId) || notes[0] || null;
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2000);
  }

  function escapeHtml(str) {
    return str
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function sanitizeUrl(url) {
    const trimmed = url.trim();
    if (/^(https?:|mailto:|#)/i.test(trimmed)) return trimmed;
    return "#";
  }

  function parseInline(raw) {
    let text = escapeHtml(raw);
    text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
    text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => `<img src="${sanitizeUrl(url)}" alt="${alt}">`);
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => `<a href="${sanitizeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return text;
  }

  function parseMarkdown(md) {
    const lines = md.replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code blocks
      if (line.startsWith("```")) {
        const lang = escapeHtml(line.slice(3).trim());
        const codeLines = [];
        i += 1;
        while (i < lines.length && !lines[i].startsWith("```")) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        const codeText = escapeHtml(codeLines.join("\n"));
        out.push(
          `<div class="code-block-wrap"><button class="copy-code-btn" type="button">Copy</button><pre><code class="lang-${lang}">${codeText}</code></pre></div>`
        );
        continue;
      }

      // Blank lines
      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Horizontal rule
      if (/^(\*\*\*|---|___)\s*$/.test(line)) {
        out.push("<hr>");
        i += 1;
        continue;
      }

      // Headings
      const heading = line.match(/^(#{1,4})\s+(.*)$/);
      if (heading) {
        const level = heading[1].length;
        out.push(`<h${level}>${parseInline(heading[2])}</h${level}>`);
        i += 1;
        continue;
      }

      // Blockquote
      if (line.startsWith(">")) {
        const quoteLines = [];
        while (i < lines.length && lines[i].startsWith(">")) {
          quoteLines.push(parseInline(lines[i].replace(/^>\s?/, "")));
          i += 1;
        }
        out.push(`<blockquote><p>${quoteLines.join("<br>")}</p></blockquote>`);
        continue;
      }

      // Tables
      if (line.includes("|") && i + 1 < lines.length && /^\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1])) {
        const splitRow = (row) =>
          row
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => parseInline(cell.trim()));
        const headers = splitRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
          rows.push(splitRow(lines[i]));
          i += 1;
        }
        const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;
        out.push(`<table>${thead}${tbody}</table>`);
        continue;
      }

      // Unordered & task lists
      if (/^\s*[-*]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const content = lines[i].replace(/^\s*[-*]\s+/, "");
          const task = content.match(/^\[( |x|X)\]\s+(.*)$/);
          if (task) {
            const checked = task[1].toLowerCase() === "x" ? " checked" : "";
            items.push(`<li class="task-line"><input type="checkbox" disabled${checked}>${parseInline(task[2])}</li>`);
          } else {
            items.push(`<li>${parseInline(content)}</li>`);
          }
          i += 1;
        }
        out.push(`<ul>${items.join("")}</ul>`);
        continue;
      }

      // Ordered lists
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${parseInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
          i += 1;
        }
        out.push(`<ol>${items.join("")}</ol>`);
        continue;
      }

      // Paragraph
      const paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].startsWith("```") &&
        !lines[i].startsWith(">") &&
        !/^(#{1,4})\s+/.test(lines[i]) &&
        !/^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i])
      ) {
        paraLines.push(parseInline(lines[i]));
        i += 1;
      }
      out.push(`<p>${paraLines.join("<br>")}</p>`);
    }

    return out.join("\n");
  }

  function updateMetrics(text) {
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const chars = text.length;
    const mins = Math.max(1, Math.ceil(words / 200));
    els.wordCount.textContent = `${words} ${words === 1 ? "word" : "words"}`;
    els.charCount.textContent = `${chars} characters`;
    els.readTime.textContent = `${mins} min read`;
  }

  function renderPreview() {
    const text = els.editorInput.value;
    els.previewOutput.innerHTML = parseMarkdown(text);
    updateMetrics(text);

    els.previewOutput.querySelectorAll(".copy-code-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const code = btn.parentElement.querySelector("code").textContent;
        try {
          await navigator.clipboard.writeText(code);
          btn.textContent = "Copied!";
          setTimeout(() => (btn.textContent = "Copy"), 1500);
        } catch {
          showToast("Could not copy code");
        }
      });
    });
  }

  function renderNoteList() {
    els.noteList.innerHTML = "";
    const filtered = notes
      .filter((n) => `${n.title} ${n.content}`.toLowerCase().includes(searchTerm))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    if (!filtered.length) {
      els.noteList.innerHTML = '<li class="muted" style="padding:12px;font-size:0.86rem;">No matching notes.</li>';
      return;
    }

    filtered.forEach((note) => {
      const li = document.createElement("li");
      li.className = `note-item${note.id === activeId ? " active" : ""}`;

      const title = document.createElement("span");
      title.className = "note-item-title";
      title.textContent = note.title || "Untitled note";

      const date = document.createElement("span");
      date.className = "note-item-date";
      date.textContent = new Date(note.updatedAt).toLocaleDateString([], { month: "short", day: "numeric" });

      const del = document.createElement("button");
      del.className = "note-del-btn";
      del.type = "button";
      del.textContent = "🗑";
      del.setAttribute("aria-label", `Delete ${title.textContent}`);
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        notes = notes.filter((n) => n.id !== note.id);
        if (!notes.length) {
          notes.push({ id: makeId(), title: "Untitled note", content: "", updatedAt: Date.now() });
        }
        if (activeId === note.id) activeId = notes[0].id;
        saveNotes();
        syncActiveNote();
      });

      li.addEventListener("click", () => {
        activeId = note.id;
        els.sidebar.classList.remove("open");
        syncActiveNote();
      });

      li.append(title, date, del);
      els.noteList.appendChild(li);
    });
  }

  function syncActiveNote() {
    const active = getActiveNote();
    if (!active) return;
    activeId = active.id;
    els.noteTitleInput.value = active.title;
    els.editorInput.value = active.content;
    renderNoteList();
    renderPreview();
  }

  function wrapSelection(prefix, suffix = "", placeholder = "text") {
    const ta = els.editorInput;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end) || placeholder;
    ta.setRangeText(`${prefix}${selected}${suffix}`, start, end, "select");
    ta.focus();
    handleContentChange();
  }

  function applyToolbar(action) {
    switch (action) {
      case "h1": wrapSelection("# ", "", "Heading 1"); break;
      case "h2": wrapSelection("## ", "", "Heading 2"); break;
      case "bold": wrapSelection("**", "**", "bold text"); break;
      case "italic": wrapSelection("*", "*", "italic text"); break;
      case "strike": wrapSelection("~~", "~~", "strikethrough"); break;
      case "code": wrapSelection("`", "`", "code"); break;
      case "codeblock": wrapSelection("\n```js\n", "\n```\n", "// code here"); break;
      case "quote": wrapSelection("> ", "", "Quote"); break;
      case "list": wrapSelection("- ", "", "List item"); break;
      case "task": wrapSelection("- [ ] ", "", "Task item"); break;
      case "table":
        wrapSelection("\n| Column 1 | Column 2 |\n| :--- | :--- |\n| Cell 1 | Cell 2 |\n", "", "");
        break;
      case "link": wrapSelection("[", "](https://example.com)", "Link text"); break;
      default: break;
    }
  }

  function handleContentChange() {
    const active = getActiveNote();
    if (!active) return;
    active.content = els.editorInput.value;
    active.updatedAt = Date.now();
    saveNotes();
    renderPreview();
    renderNoteList();
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function slugify(text) {
    return (text || "note").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "note";
  }

  // Events
  els.editorInput.addEventListener("input", handleContentChange);
  els.noteTitleInput.addEventListener("input", () => {
    const active = getActiveNote();
    if (!active) return;
    active.title = els.noteTitleInput.value;
    active.updatedAt = Date.now();
    saveNotes();
    renderNoteList();
  });

  els.newNoteBtn.addEventListener("click", () => {
    const note = {
      id: makeId(),
      title: "Untitled note",
      content: "# Untitled note\n\n",
      updatedAt: Date.now(),
    };
    notes.unshift(note);
    activeId = note.id;
    saveNotes();
    syncActiveNote();
    els.noteTitleInput.select();
  });

  els.searchInput.addEventListener("input", () => {
    searchTerm = els.searchInput.value.trim().toLowerCase();
    renderNoteList();
  });

  els.toolbarButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyToolbar(btn.dataset.action));
  });

  els.copyHtmlBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.previewOutput.innerHTML);
      showToast("HTML copied to clipboard");
    } catch {
      showToast("Clipboard permission denied");
    }
  });

  els.exportMdBtn.addEventListener("click", () => {
    const active = getActiveNote();
    if (!active) return;
    downloadFile(`${slugify(active.title)}.md`, active.content, "text/markdown");
    showToast("Downloaded Markdown file");
  });

  els.exportHtmlBtn.addEventListener("click", () => {
    const active = getActiveNote();
    if (!active) return;
    const htmlDoc = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(active.title)}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.65;color:#111}pre{background:#f1f5f9;padding:14px;border-radius:8px;overflow:auto}code{background:#f1f5f9;padding:2px 5px;border-radius:4px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:8px}</style></head><body>${els.previewOutput.innerHTML}</body></html>`;
    downloadFile(`${slugify(active.title)}.html`, htmlDoc, "text/html");
    showToast("Downloaded HTML file");
  });

  els.printBtn.addEventListener("click", () => window.print());
  els.sidebarToggle.addEventListener("click", () => els.sidebar.classList.toggle("open"));

  els.mobileTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      els.mobileTabs.forEach((t) => t.classList.toggle("active", t === tab));
      els.splitPane.setAttribute("data-view", tab.dataset.view);
    });
  });

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    els.themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
    localStorage.setItem(THEME_KEY, theme);
  }

  els.themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  applyTheme(localStorage.getItem(THEME_KEY) || "dark");
  syncActiveNote();
})();
