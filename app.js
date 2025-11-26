/* ======================================================
   FlashNotes PRO — final upgraded app.js
   ====================================================== */

(() => {
  // DOM references
  const noteText = document.getElementById("noteText");
  const noteTag = document.getElementById("noteTag");
  const addNoteBtn = document.getElementById("addNoteBtn");
  const saveDraftBtn = document.getElementById("saveDraftBtn");
  const pinnedContainer = document.getElementById("pinned-container");
  const notesContainer = document.getElementById("notes-container");
  const emptyMsg = document.getElementById("emptyMsg");
  const searchBar = document.getElementById("searchBar");
  const resetFilter = document.getElementById("resetFilter");
  const themeToggle = document.getElementById("themeToggle");
  const exportJSON = document.getElementById("exportJSON");
  const exportTXT = document.getElementById("exportTXT");
  const colorButtons = Array.from(document.querySelectorAll(".color-btn"));
  const sortSelect = document.getElementById("sortSelect");
  const searchCountEl = document.getElementById("searchCount");
  const snackbar = document.getElementById("snackbar");
  const snackMsg = document.getElementById("snackMsg");
  const snackUndo = document.getElementById("snackUndo");
  const modalBackdrop = document.getElementById("modal-backdrop");
  const modal = document.getElementById("modal");
  const modalTextarea = document.getElementById("modal-textarea");
  const modalClose = document.getElementById("modalClose");
  const modalCancel = document.getElementById("modalCancel");
  const modalSave = document.getElementById("modalSave");

  // state
  let notes = [];
  let selectedColor = "#fff8b0";
  let lastDeleted = null;
  let editingNote = null;
  let searchTimer = null;
  let snackTimer = null;

  // constants
  const STORAGE_KEY = "flashnotes_notes_v2";
  const DRAFT_KEY = "flashnotes_draft_v2";
  const THEME_KEY = "flashnotes_theme_v2";

  // helpers
  function uid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  function now() {
    return Date.now();
  }
  function saveNotes() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }
  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  function saveDraft() {
    localStorage.setItem(DRAFT_KEY, noteText.value || "");
  }
  function loadDraft() {
    const d = localStorage.getItem(DRAFT_KEY);
    if (d) noteText.value = d;
  }
  function setTheme(theme) {
    if (theme === "light") {
      document.body.classList.add("light");
      themeToggle.innerText = "🌙 Dark Mode";
      themeToggle.setAttribute("aria-pressed", "true");
    } else {
      document.body.classList.remove("light");
      themeToggle.innerText = "☀ Light Mode";
      themeToggle.setAttribute("aria-pressed", "false");
    }
    localStorage.setItem(THEME_KEY, theme);
  }
  function formatDate(ts) {
    return new Date(ts).toLocaleString();
  }

  // sanitize/escape helper (for creating text nodes)
  function escapeHTML(s) {
    const div = document.createElement("div");
    div.textContent = s;
    return div.innerHTML;
  }

  // highlight in safe DOM way: returns DocumentFragment with highlights
  function highlightDOM(text, query) {
    const frag = document.createDocumentFragment();
    if (!query) {
      frag.appendChild(document.createTextNode(text));
      return frag;
    }
    const q = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // escape
    const regex = new RegExp(q, "i");
    let remaining = text;
    let match;
    while ((match = regex.exec(remaining))) {
      const before = remaining.slice(0, match.index);
      if (before) frag.appendChild(document.createTextNode(before));
      const mark = document.createElement("mark");
      mark.textContent = match[0];
      frag.appendChild(mark);
      remaining = remaining.slice(match.index + match[0].length);
      // find next (case-insensitive) by resetting regex lastIndex
    }
    if (remaining) frag.appendChild(document.createTextNode(remaining));
    return frag;
  }

  // render notes efficiently
  function renderNotes(filter = "") {
    // clear containers
    pinnedContainer.innerHTML = "";
    notesContainer.innerHTML = "";

    // filter
    const q = (filter || "").trim().toLowerCase();

    const filtered = notes.filter((n) => {
      if (!q) return true;
      return (
        n.text.toLowerCase().includes(q) ||
        (n.tag || "").toLowerCase().includes(q)
      );
    });

    // update live results count
    if (searchCountEl) {
      searchCountEl.textContent = filtered.length
        ? `${filtered.length} note${filtered.length > 1 ? "s" : ""}`
        : "No results";
    }

    if (filtered.length === 0) {
      emptyMsg.style.display = "block";
      notesContainer.appendChild(emptyMsg);
      return;
    } else {
      emptyMsg.style.display = "none";
    }

    const ordered = sortNotes(filtered);

    // build fragments
    const pinnedFrag = document.createDocumentFragment();
    const mainFrag = document.createDocumentFragment();

    ordered.forEach((note) => {
      const card = buildNoteCard(note, q);
      if (note.isPinned) pinnedFrag.appendChild(card);
      else mainFrag.appendChild(card);
    });

    pinnedContainer.appendChild(pinnedFrag);
    notesContainer.appendChild(mainFrag);
  }

  function sortNotes(arr) {
    switch (sortSelect.value) {
      case "newest":
        return arr.slice().sort((a, b) => b.timestamp - a.timestamp);
      case "oldest":
        return arr.slice().sort((a, b) => a.timestamp - b.timestamp);
      case "color":
        return arr
          .slice()
          .sort((a, b) => (a.color || "").localeCompare(b.color || ""));
      case "pinned":
      default:
        return arr
          .slice()
          .sort(
            (a, b) =>
              Number(b.isPinned) - Number(a.isPinned) ||
              b.timestamp - a.timestamp
          );
    }
  }

  // Build a DOM card (safe text insertion)
  function buildNoteCard(note, query = "") {
    const card = document.createElement("div");
    card.className = "note-card";
    card.setAttribute("role", "listitem");
    card.setAttribute("draggable", "true");
    card.dataset.id = note.id;

    // color surface: apply color but keep contrast in dark/light
    if (note.color) {
      card.style.background = note.color;
      // add subtle overlay so content remains readable
      card.style.boxShadow = "inset 0 -40px 120px rgba(0,0,0,0.12)";
    }

    // content
    const content = document.createElement("div");
    content.className = "note-content";
    content.appendChild(highlightDOM(note.text, query));

    // meta
    const meta = document.createElement("div");
    meta.className = "note-meta";
    const tagBtn = document.createElement("button");
    tagBtn.className = "note-tag";
    tagBtn.type = "button";
    tagBtn.textContent = note.tag || "untagged";
    tagBtn.title = "Filter by this tag";
    tagBtn.addEventListener("click", () => {
      searchBar.value = note.tag || "";
      debouncedSearch();
      searchBar.focus();
    });

    const ts = document.createElement("div");
    ts.className = "note-timestamp";
    ts.textContent = formatDate(note.timestamp);

    meta.appendChild(tagBtn);
    meta.appendChild(ts);

    // actions
    const actions = document.createElement("div");
    actions.className = "card-actions";

    // Pin
    const pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.textContent = note.isPinned ? "📌 Unpin" : "📌 Pin";
    pinBtn.addEventListener("click", () => {
      note.isPinned = !note.isPinned;
      saveNotes();
      renderNotes(searchBar.value);
    });

    // Edit
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "✏️ Edit";
    editBtn.addEventListener("click", () => openEditModal(note));

    // Delete
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "🗑️ Delete";
    delBtn.addEventListener("click", () => {
      scheduleDelete(note);
    });

    actions.append(pinBtn, editBtn, delBtn);

    // pin indicator
    if (note.isPinned) {
      const pmark = document.createElement("div");
      pmark.className = "pin-indicator";
      pmark.textContent = "📌";
      card.appendChild(pmark);
    }

    // assembly
    card.appendChild(content);
    card.appendChild(meta);
    card.appendChild(actions);

    // drag events
    card.addEventListener("dragstart", (e) => {
      card.classList.add("dragging");
      e.dataTransfer.setData("text/plain", note.id);
      e.dataTransfer.effectAllowed = "move";
      setTimeout(() => (card.style.opacity = ".6"), 10);
    });
    card.addEventListener("dragend", () => {
      card.classList.remove("dragging");
      card.style.opacity = "1";
      document
        .querySelectorAll(".note-card.drop-target")
        .forEach((n) => n.classList.remove("drop-target"));
    });

    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      const target = e.currentTarget;
      document
        .querySelectorAll(".note-card")
        .forEach((n) => n.classList.remove("drop-target"));
      target.classList.add("drop-target");
    });

    card.addEventListener("drop", (e) => {
      e.preventDefault();
      const draggedId = e.dataTransfer.getData("text/plain");
      const targetId = card.dataset.id;
      reorderByDrag(draggedId, targetId);
    });

    return card;
  }

  // reorder notes after drag drop (simple logic)
  function reorderByDrag(draggedId, targetId) {
    const fromIndex = notes.findIndex((n) => n.id === draggedId);
    const toIndex = notes.findIndex((n) => n.id === targetId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;
    const [item] = notes.splice(fromIndex, 1);
    notes.splice(toIndex, 0, item);
    saveNotes();
    renderNotes(searchBar.value);
  }

  // Delete with undo
  function scheduleDelete(note) {
    const idx = notes.findIndex((n) => n.id === note.id);
    if (idx === -1) return;
    lastDeleted = { note: { ...note }, index: idx };
    // remove visually & persist after 250ms (allows CSS fade)
    const cardEl = document.querySelector(`.note-card[data-id="${note.id}"]`);
    if (cardEl) cardEl.classList.add("fade-out");
    setTimeout(() => {
      notes.splice(idx, 1);
      saveNotes();
      renderNotes(searchBar.value);
      showSnackbar("Note deleted", undoLastDelete);
    }, 200);
  }
  function undoLastDelete() {
    if (!lastDeleted) return;
    notes.splice(lastDeleted.index, 0, lastDeleted.note);
    saveNotes();
    renderNotes(searchBar.value);
    lastDeleted = null;
  }

  // Snackbar
  function showSnackbar(message, onUndo) {
    if (snackTimer) {
      clearTimeout(snackTimer);
      snackTimer = null;
    }
    snackMsg.textContent = message;
    snackbar.hidden = false;
    snackUndo.onclick = () => {
      if (typeof onUndo === "function") onUndo();
      hideSnackbar();
    };
    snackTimer = setTimeout(hideSnackbar, 4500);
  }
  function hideSnackbar() {
    snackbar.hidden = true;
    if (snackTimer) {
      clearTimeout(snackTimer);
      snackTimer = null;
    }
  }

  // Edit modal
  function openEditModal(note) {
    editingNote = note;
    modalBackdrop.hidden = false;
    modalBackdrop.classList.add("show");
    modalTextarea.value = note.text;
    setTimeout(() => modalTextarea.focus(), 60);
  }
  function closeModal() {
    modalBackdrop.hidden = true;
    modalBackdrop.classList.remove("show");
    editingNote = null;
  }
  function saveModalEdit() {
    if (!editingNote) return;
    const val = modalTextarea.value.trim();
    if (!val) {
      alert("Note cannot be empty.");
      return;
    }
    editingNote.text = val;
    editingNote.timestamp = now();
    saveNotes();
    renderNotes(searchBar.value);
    closeModal();
  }

  // Utilities
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Events & interactions
  addNoteBtn.addEventListener("click", () => {
    const text = noteText.value.trim();
    const tag = noteTag.value.trim();
    if (!text) {
      alert("Please write a note.");
      return;
    }
    const newNote = {
      id: uid(),
      text,
      tag,
      color: selectedColor,
      timestamp: now(),
      isPinned: false,
    };
    notes.unshift(newNote);
    saveNotes();
    // clear inputs & draft
    noteText.value = "";
    noteTag.value = "";
    localStorage.removeItem(DRAFT_KEY);
    renderNotes(searchBar.value);
  });

  saveDraftBtn.addEventListener("click", () => {
    saveDraft();
    showSnackbar("Draft saved");
  });

  // color picker
  colorButtons.forEach((btn) => {
    const color = btn.dataset.color;
    btn.style.background = color;
    btn.addEventListener("click", () => {
      colorButtons.forEach((b) => {
        b.classList.remove("selected");
        b.setAttribute("aria-checked", "false");
      });
      btn.classList.add("selected");
      btn.setAttribute("aria-checked", "true");
      selectedColor = color;
      // show selected border strongly
      btn.focus();
    });
  });

  // search debounce
  function debounce(fn, ms = 200) {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  }
  const debouncedSearch = debounce(() => renderNotes(searchBar.value), 180);
  searchBar.addEventListener("input", debouncedSearch);

  resetFilter.addEventListener("click", () => {
    searchBar.value = "";
    renderNotes();
    searchBar.focus();
  });

  sortSelect.addEventListener("change", () => renderNotes(searchBar.value));

  // theme toggle
  themeToggle.addEventListener("click", () => {
    const isLight = document.body.classList.toggle("light");
    setTheme(isLight ? "light" : "dark");
  });

  // export
  exportJSON.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], {
      type: "application/json",
    });
    downloadBlob(blob, "flashnotes.json");
  });
  exportTXT.addEventListener("click", () => {
    const text = notes
      .map(
        (n) =>
          `[${formatDate(n.timestamp)}] ${n.tag ? `#${n.tag} ` : ""}${n.text}`
      )
      .join("\n\n");
    const blob = new Blob([text], { type: "text/plain" });
    downloadBlob(blob, "flashnotes.txt");
  });

  // modal buttons
  modalClose.addEventListener("click", closeModal);
  modalCancel.addEventListener("click", closeModal);
  modalSave.addEventListener("click", saveModalEdit);

  // keyboard shortcuts
  noteText.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      addNoteBtn.click();
    }
  });
  document.addEventListener("keydown", (e) => {
  const el = document.activeElement;

  // When typing inside input/textarea/modal → DO NOT trigger shortcuts
  const typing =
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.closest("#modal-backdrop");

  if (!typing) {
    // "/" → focus search bar
    if (e.key === "/") {
      e.preventDefault();
      searchBar.focus();
      return;
    }

    // "T" → toggle theme (ONLY when not typing)
    if (e.key.toLowerCase() === "t") {
      e.preventDefault();
      themeToggle.click();
      return;
    }
  }

  // ESC always closes modal/snackbar
  if (e.key === "Escape") {
    if (!modalBackdrop.hidden) closeModal();
    else hideSnackbar();
  }
});

  // drag & drop on container to allow re-order dropping at end
  notesContainer.addEventListener("dragover", (e) => e.preventDefault());
  notesContainer.addEventListener("drop", (e) => {
    e.preventDefault();
    const draggedId = e.dataTransfer.getData("text/plain");
    const draggedIndex = notes.findIndex((n) => n.id === draggedId);
    if (draggedIndex === -1) return;
    const item = notes.splice(draggedIndex, 1)[0];
    notes.push(item);
    saveNotes();
    renderNotes(searchBar.value);
  });

  // CRUD helpers
  function scheduleInitialRender() {
    // render only once and correct initial duplicates
    renderNotes();
  }

  // autosave draft input (throttled)
  let draftTimer = null;
  noteText.addEventListener("input", () => {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      saveDraft();
      draftTimer = null;
    }, 700);
  });

  // undo restore
  snackUndo.addEventListener("click", () => undoLastDelete());

  function undoLastDelete() {
    undoLastDeleteImpl();
  } // placeholder

  // expose internal undo implementation cleanly
  function undoLastDeleteImpl() {
    if (!lastDeleted) return;
    notes.splice(lastDeleted.index, 0, lastDeleted.note);
    saveNotes();
    renderNotes(searchBar.value);
    lastDeleted = null;
  }

  // initialize app
  function init() {
    // load theme
    const theme = localStorage.getItem(THEME_KEY) || "dark";
    setTheme(theme);

    // load notes
    notes = loadNotes();
    // load draft
    loadDraft();

    scheduleInitialRender();
  }

  // Small fix: ensure undo function references correct impl
  undoLastDelete = undoLastDeleteImpl;

  // Start
  init();
})();
