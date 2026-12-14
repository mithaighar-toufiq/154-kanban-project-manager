"use strict";
/* #154 Kanban Project Manager — Advanced
   Local-only kanban: multiple boards, columns, cards, drag-and-drop,
   filters, stats, JSON export/import. Data in localStorage only. */

var STORAGE_KEY = "kanban154-state-v1";
var PRIORITIES = ["low", "medium", "high", "urgent"];

function uid() {
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
}
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function todayStr() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}
function isOverdue(card) {
  return !!card.due && card.due < todayStr();
}
function isDoneColumn(col) {
  return /^(done|completed|complete|finished)$/i.test(col.title.trim());
}

function seedState() {
  var inDays = function (n) {
    var d = new Date(); d.setDate(d.getDate() + n);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  };
  var board = {
    id: uid(), name: "TOUSI Launch Board",
    columns: [
      { id: uid(), title: "To Do", cards: [
        { id: uid(), title: "Design landing page hero", desc: "Dark slate-teal theme, real product shots only.",
          labels: ["design"], priority: "high", due: inDays(3), assignee: "Toufiq",
          checklist: [{ text: "Wireframe", done: true }, { text: "Copy draft", done: false }, { text: "Mobile check", done: false }] },
        { id: uid(), title: "Write API documentation", desc: "Endpoints, auth, error codes.",
          labels: ["backend", "docs"], priority: "medium", due: inDays(-1), assignee: "Toufiq", checklist: [] }
      ]},
      { id: uid(), title: "In Progress", cards: [
        { id: uid(), title: "Build chat rooms feature", desc: "Multi-room chat with typing indicator.",
          labels: ["frontend"], priority: "urgent", due: inDays(1), assignee: "Toufiq",
          checklist: [{ text: "Room list", done: true }, { text: "Typing indicator", done: true }, { text: "Reactions", done: false }] }
      ]},
      { id: uid(), title: "Review", cards: [
        { id: uid(), title: "Review expense tracker", desc: "Check totals and month filter.",
          labels: ["qa"], priority: "low", due: inDays(5), assignee: "", checklist: [] }
      ]},
      { id: uid(), title: "Done", cards: [
        { id: uid(), title: "Set up project folders", desc: "Sequence-wise folders for all projects.",
          labels: ["setup"], priority: "medium", due: inDays(-4), assignee: "Toufiq",
          checklist: [{ text: "Create folders", done: true }, { text: "Verify count", done: true }] }
      ]}
    ]
  };
  return { boards: [board], activeBoardId: board.id };
}

function loadState() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedState();
    var parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.boards) || !parsed.boards.length) return seedState();
    if (!parsed.boards.some(function (b) { return b.id === parsed.activeBoardId; })) {
      parsed.activeBoardId = parsed.boards[0].id;
    }
    return parsed;
  } catch (e) {
    return seedState();
  }
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable: app still works in-memory */ }
}

var state = loadState();
var filters = { search: "", label: "", priority: "" };
var editing = null; /* {columnId, cardId|null} */
var promptCallback = null;
var dragInfo = null; /* {columnId, cardId} */

function activeBoard() {
  return state.boards.find(function (b) { return b.id === state.activeBoardId; }) || state.boards[0];
}
function findColumn(board, columnId) {
  return board.columns.find(function (c) { return c.id === columnId; }) || null;
}
function findCard(board, columnId, cardId) {
  var col = findColumn(board, columnId);
  if (!col) return null;
  return col.cards.find(function (c) { return c.id === cardId; }) || null;
}

/* ---------- Core operations (also used by tests via window.KanbanApp) ---------- */
function addBoard(name) {
  name = String(name || "").trim();
  if (!name) return { ok: false, error: "Board name cannot be empty." };
  var board = { id: uid(), name: name, columns: [
    { id: uid(), title: "To Do", cards: [] },
    { id: uid(), title: "In Progress", cards: [] },
    { id: uid(), title: "Done", cards: [] }
  ]};
  state.boards.push(board);
  state.activeBoardId = board.id;
  saveState(); render();
  return { ok: true, board: board };
}
function renameBoard(boardId, name) {
  name = String(name || "").trim();
  if (!name) return { ok: false, error: "Board name cannot be empty." };
  var b = state.boards.find(function (x) { return x.id === boardId; });
  if (!b) return { ok: false, error: "Board not found." };
  b.name = name; saveState(); render();
  return { ok: true };
}
function deleteBoard(boardId) {
  if (state.boards.length <= 1) return { ok: false, error: "At least one board must remain." };
  var idx = state.boards.findIndex(function (b) { return b.id === boardId; });
  if (idx < 0) return { ok: false, error: "Board not found." };
  state.boards.splice(idx, 1);
  if (state.activeBoardId === boardId) state.activeBoardId = state.boards[0].id;
  saveState(); render();
  return { ok: true };
}
function addColumn(title) {
  title = String(title || "").trim();
  if (!title) return { ok: false, error: "Column name cannot be empty." };
  var col = { id: uid(), title: title, cards: [] };
  activeBoard().columns.push(col);
  saveState(); render();
  return { ok: true, column: col };
}
function renameColumn(columnId, title) {
  title = String(title || "").trim();
  if (!title) return { ok: false, error: "Column name cannot be empty." };
  var col = findColumn(activeBoard(), columnId);
  if (!col) return { ok: false, error: "Column not found." };
  col.title = title; saveState(); render();
  return { ok: true };
}
function deleteColumn(columnId) {
  var board = activeBoard();
  var idx = board.columns.findIndex(function (c) { return c.id === columnId; });
  if (idx < 0) return { ok: false, error: "Column not found." };
  board.columns.splice(idx, 1);
  saveState(); render();
  return { ok: true };
}
function moveColumn(columnId, dir) {
  var cols = activeBoard().columns;
  var idx = cols.findIndex(function (c) { return c.id === columnId; });
  var target = idx + dir;
  if (idx < 0 || target < 0 || target >= cols.length) return { ok: false, error: "Cannot move column further." };
  var tmp = cols[idx]; cols[idx] = cols[target]; cols[target] = tmp;
  saveState(); render();
  return { ok: true };
}
function normalizeCard(data) {
  var labels = Array.isArray(data.labels) ? data.labels :
    String(data.labels || "").split(",").map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
  var checklist = Array.isArray(data.checklist) ? data.checklist.filter(function (i) { return i && String(i.text || "").trim(); })
    .map(function (i) { return { text: String(i.text).trim(), done: !!i.done }; }) : [];
  return {
    title: String(data.title || "").trim(),
    desc: String(data.desc || "").trim(),
    labels: labels,
    priority: PRIORITIES.indexOf(data.priority) >= 0 ? data.priority : "medium",
    due: /^\d{4}-\d{2}-\d{2}$/.test(data.due || "") ? data.due : "",
    assignee: String(data.assignee || "").trim(),
    checklist: checklist
  };
}
function addCard(columnId, data) {
  var col = findColumn(activeBoard(), columnId);
  if (!col) return { ok: false, error: "Column not found." };
  var card = normalizeCard(data || {});
  if (!card.title) return { ok: false, error: "Card title cannot be empty." };
  card.id = uid();
  col.cards.push(card);
  saveState(); render();
  return { ok: true, card: card };
}
function updateCard(columnId, cardId, data) {
  var card = findCard(activeBoard(), columnId, cardId);
  if (!card) return { ok: false, error: "Card not found." };
  var next = normalizeCard(data || {});
  if (!next.title) return { ok: false, error: "Card title cannot be empty." };
  Object.assign(card, next);
  saveState(); render();
  return { ok: true, card: card };
}
function deleteCard(columnId, cardId) {
  var col = findColumn(activeBoard(), columnId);
  if (!col) return { ok: false, error: "Column not found." };
  var idx = col.cards.findIndex(function (c) { return c.id === cardId; });
  if (idx < 0) return { ok: false, error: "Card not found." };
  col.cards.splice(idx, 1);
  saveState(); render();
  return { ok: true };
}
function moveCard(fromColumnId, cardId, toColumnId, toIndex) {
  var board = activeBoard();
  var from = findColumn(board, fromColumnId);
  var to = findColumn(board, toColumnId);
  if (!from || !to) return { ok: false, error: "Column not found." };
  var idx = from.cards.findIndex(function (c) { return c.id === cardId; });
  if (idx < 0) return { ok: false, error: "Card not found." };
  var card = from.cards.splice(idx, 1)[0];
  var insertAt = (typeof toIndex === "number" && toIndex >= 0 && toIndex <= to.cards.length) ? toIndex : to.cards.length;
  to.cards.splice(insertAt, 0, card);
  saveState(); render();
  return { ok: true };
}
function moveCardBy(columnId, cardId, dir) {
  var cols = activeBoard().columns;
  var idx = cols.findIndex(function (c) { return c.id === columnId; });
  var target = idx + dir;
  if (idx < 0 || target < 0 || target >= cols.length) return { ok: false, error: "No column in that direction." };
  return moveCard(columnId, cardId, cols[target].id);
}
function cardMatches(card) {
  if (filters.priority && card.priority !== filters.priority) return false;
  if (filters.label && card.labels.indexOf(filters.label) < 0) return false;
  if (filters.search) {
    var hay = (card.title + " " + card.desc + " " + card.assignee + " " + card.labels.join(" ")).toLowerCase();
    if (hay.indexOf(filters.search.toLowerCase()) < 0) return false;
  }
  return true;
}
function boardStats(board) {
  var total = 0, overdue = 0, done = 0, checkTotal = 0, checkDone = 0;
  board.columns.forEach(function (col) {
    col.cards.forEach(function (card) {
      total++;
      if (isDoneColumn(col)) done++;
      else if (isOverdue(card)) overdue++;
      card.checklist.forEach(function (i) { checkTotal++; if (i.done) checkDone++; });
    });
  });
  return {
    total: total, overdue: overdue, done: done,
    completion: total ? Math.round((done / total) * 100) : 0,
    checkTotal: checkTotal, checkDone: checkDone,
    perColumn: board.columns.map(function (c) { return { title: c.title, count: c.cards.length }; })
  };
}
function exportJSON() {
  return JSON.stringify({ app: "kanban-154", version: 1, exportedAt: new Date().toISOString(), board: activeBoard() }, null, 2);
}
function importJSON(text) {
  var parsed;
  try { parsed = JSON.parse(text); } catch (e) { return { ok: false, error: "Invalid JSON file." }; }
  var board = parsed && parsed.board ? parsed.board : parsed;
  if (!board || typeof board.name !== "string" || !Array.isArray(board.columns)) {
    return { ok: false, error: "JSON does not contain a valid board." };
  }
  var clean = { id: uid(), name: board.name.trim() || "Imported board", columns: [] };
  board.columns.forEach(function (col) {
    var c = { id: uid(), title: String(col.title || "Column").trim() || "Column", cards: [] };
    (Array.isArray(col.cards) ? col.cards : []).forEach(function (raw) {
      var card = normalizeCard(raw || {});
      if (card.title) { card.id = uid(); c.cards.push(card); }
    });
    clean.columns.push(c);
  });
  state.boards.push(clean);
  state.activeBoardId = clean.id;
  saveState(); render();
  return { ok: true, board: clean };
}

/* ---------- Rendering ---------- */
function el(id) { return document.getElementById(id); }
function showMessage(text, isError) {
  var m = el("message");
  m.textContent = text || "";
  m.className = "message" + (isError ? " err" : "");
}
function allLabels(board) {
  var set = {};
  board.columns.forEach(function (col) {
    col.cards.forEach(function (card) { card.labels.forEach(function (l) { set[l] = true; }); });
  });
  return Object.keys(set).sort();
}
function renderStats(board) {
  var s = boardStats(board);
  el("statsBar").innerHTML =
    '<div class="stat"><b>' + s.total + '</b><span>Total cards</span></div>' +
    '<div class="stat good"><b>' + s.completion + '%</b><span>Completion (' + s.done + ' done)</span></div>' +
    '<div class="stat' + (s.overdue ? " warn" : "") + '"><b>' + s.overdue + '</b><span>Overdue</span></div>' +
    '<div class="stat"><b>' + s.checkDone + "/" + s.checkTotal + '</b><span>Checklist items</span></div>' +
    '<div class="stat"><b>' + board.columns.length + '</b><span>Columns</span></div>';
}
function cardHTML(col, card, colIndex, colCount) {
  var labels = card.labels.map(function (l) { return '<span class="chip label">' + esc(l) + "</span>"; }).join("");
  var due = card.due
    ? '<span class="chip due' + (isOverdue(card) && !isDoneColumn(col) ? " overdue" : "") + '">Due ' + esc(card.due) +
      (isOverdue(card) && !isDoneColumn(col) ? " (overdue)" : "") + "</span>"
    : "";
  var assignee = card.assignee ? '<span class="chip assignee">' + esc(card.assignee) + "</span>" : "";
  var check = "";
  if (card.checklist.length) {
    var doneCount = card.checklist.filter(function (i) { return i.done; }).length;
    var pct = Math.round((doneCount / card.checklist.length) * 100);
    check = '<div class="check-progress">Checklist ' + doneCount + "/" + card.checklist.length +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div></div>';
  }
  return '<article class="card p-' + card.priority + '" draggable="true" data-column-id="' + col.id + '" data-card-id="' + card.id + '">' +
    "<h3>" + esc(card.title) + "</h3>" +
    (card.desc ? '<p class="desc">' + esc(card.desc) + "</p>" : "") +
    '<div class="meta"><span class="chip prio-' + card.priority + '">' + card.priority + "</span>" + labels + due + assignee + "</div>" +
    check +
    '<div class="card-actions">' +
      '<button type="button" class="icon-btn" data-act="left" title="Move to previous column" aria-label="Move left"' + (colIndex === 0 ? " disabled" : "") + "><svg width='11' height='11' viewBox='0 0 24 24' fill='currentColor' aria-hidden='true'><path d='M17 4v16L6 12z'/></svg></button>" +
      '<button type="button" class="icon-btn" data-act="right" title="Move to next column" aria-label="Move right"' + (colIndex === colCount - 1 ? " disabled" : "") + "><svg width='11' height='11' viewBox='0 0 24 24' fill='currentColor' aria-hidden='true'><path d='M7 4v16l11-8z'/></svg></button>" +
      '<span class="spacer"></span>' +
      '<button type="button" class="icon-btn" data-act="edit" title="Edit card">Edit</button>' +
      '<button type="button" class="icon-btn" data-act="delete" title="Delete card">Delete</button>' +
    "</div></article>";
}
function render() {
  var board = activeBoard();
  /* board selector */
  el("boardSelect").innerHTML = state.boards.map(function (b) {
    return '<option value="' + b.id + '"' + (b.id === board.id ? " selected" : "") + ">" + esc(b.name) + "</option>";
  }).join("");
  /* label filter options (keep selection) */
  var labels = allLabels(board);
  if (filters.label && labels.indexOf(filters.label) < 0) filters.label = "";
  el("labelFilter").innerHTML = '<option value="">All labels</option>' + labels.map(function (l) {
    return '<option value="' + esc(l) + '"' + (l === filters.label ? " selected" : "") + ">" + esc(l) + "</option>";
  }).join("");
  renderStats(board);
  var filtering = !!(filters.search || filters.label || filters.priority);
  var shown = 0, total = 0;
  el("board").innerHTML = board.columns.map(function (col, colIndex) {
    var visible = col.cards.filter(cardMatches);
    shown += visible.length; total += col.cards.length;
    var cards = visible.length
      ? visible.map(function (card) { return cardHTML(col, card, colIndex, board.columns.length); }).join("")
      : '<div class="empty-col">' + (filtering ? "No cards match filters" : "No cards yet") + "</div>";
    return '<section class="column" data-column-id="' + col.id + '">' +
      '<div class="column-head"><h2>' + esc(col.title) + '</h2><span class="count-badge">' + col.cards.length + "</span>" +
      '<button type="button" class="icon-btn" data-col-act="left" title="Move column left" aria-label="Move column left"' + (colIndex === 0 ? " disabled" : "") + "><svg width='11' height='11' viewBox='0 0 24 24' fill='currentColor' aria-hidden='true'><path d='M17 4v16L6 12z'/></svg></button>" +
      '<button type="button" class="icon-btn" data-col-act="right" title="Move column right" aria-label="Move column right"' + (colIndex === board.columns.length - 1 ? " disabled" : "") + "><svg width='11' height='11' viewBox='0 0 24 24' fill='currentColor' aria-hidden='true'><path d='M7 4v16l11-8z'/></svg></button>" +
      '<button type="button" class="icon-btn" data-col-act="rename" title="Rename column">Rename</button>' +
      '<button type="button" class="icon-btn" data-col-act="delete" title="Delete column">Delete</button></div>' +
      '<div class="cards">' + cards + "</div>" +
      '<div class="add-card"><button type="button" class="btn" data-col-act="add-card">+ Add card</button></div>' +
      "</section>";
  }).join("");
  el("filterInfo").textContent = filtering ? ("Showing " + shown + " of " + total + " cards") : "";
}

/* ---------- Card modal ---------- */
function openCardModal(columnId, cardId) {
  editing = { columnId: columnId, cardId: cardId || null };
  var card = cardId ? findCard(activeBoard(), columnId, cardId) : null;
  el("modalTitle").textContent = card ? "Edit card" : "New card";
  el("cardTitle").value = card ? card.title : "";
  el("cardDesc").value = card ? card.desc : "";
  el("cardPriority").value = card ? card.priority : "medium";
  el("cardDue").value = card ? card.due : "";
  el("cardAssignee").value = card ? card.assignee : "";
  el("cardLabels").value = card ? card.labels.join(", ") : "";
  el("cardChecklist").value = card
    ? card.checklist.map(function (i) { return (i.done ? "[x] " : "") + i.text; }).join("\n") : "";
  el("deleteCardBtn").style.display = card ? "" : "none";
  el("modalError").textContent = "";
  el("cardModal").hidden = false;
  el("cardTitle").focus();
}
function closeCardModal() { el("cardModal").hidden = true; editing = null; }
function parseChecklistText(text) {
  return String(text || "").split("\n").map(function (line) {
    var t = line.trim();
    if (!t) return null;
    var done = /^\[x\]\s*/i.test(t);
    return { text: t.replace(/^\[(x| )\]\s*/i, "").trim(), done: done };
  }).filter(function (i) { return i && i.text; });
}
function saveCardFromModal() {
  if (!editing) return;
  var data = {
    title: el("cardTitle").value, desc: el("cardDesc").value,
    priority: el("cardPriority").value, due: el("cardDue").value,
    assignee: el("cardAssignee").value, labels: el("cardLabels").value,
    checklist: parseChecklistText(el("cardChecklist").value)
  };
  var res = editing.cardId
    ? updateCard(editing.columnId, editing.cardId, data)
    : addCard(editing.columnId, data);
  if (!res.ok) { el("modalError").textContent = res.error; return; }
  closeCardModal();
  showMessage(editing === null ? "Card saved." : "Card saved.");
}

/* ---------- Prompt modal ---------- */
function openPrompt(title, label, initial, callback) {
  el("promptTitle").textContent = title;
  el("promptLabel").textContent = label;
  el("promptInput").value = initial || "";
  el("promptError").textContent = "";
  promptCallback = callback;
  el("promptModal").hidden = false;
  el("promptInput").focus();
}
function closePrompt() { el("promptModal").hidden = true; promptCallback = null; }

/* ---------- Events ---------- */
function init() {
  render();
  el("boardSelect").addEventListener("change", function (e) {
    state.activeBoardId = e.target.value; saveState(); render();
  });
  el("newBoardBtn").addEventListener("click", function () {
    openPrompt("New board", "Board name", "", function (name) {
      var res = addBoard(name);
      if (!res.ok) return res.error;
      showMessage("Board created: " + res.board.name);
      return null;
    });
  });
  el("renameBoardBtn").addEventListener("click", function () {
    var board = activeBoard();
    openPrompt("Rename board", "Board name", board.name, function (name) {
      var res = renameBoard(board.id, name);
      if (!res.ok) return res.error;
      showMessage("Board renamed.");
      return null;
    });
  });
  el("deleteBoardBtn").addEventListener("click", function () {
    var board = activeBoard();
    if (!window.confirm('Delete board "' + board.name + '" and all its cards?')) return;
    var res = deleteBoard(board.id);
    showMessage(res.ok ? "Board deleted." : res.error, !res.ok);
  });
  el("exportBtn").addEventListener("click", function () {
    var blob = new Blob([exportJSON()], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = activeBoard().name.replace(/[^\w-]+/g, "-").toLowerCase() + "-kanban.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
    showMessage("Board exported as JSON.");
  });
  el("importBtn").addEventListener("click", function () { el("importFile").click(); });
  el("importFile").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var res = importJSON(String(reader.result || ""));
      showMessage(res.ok ? "Board imported: " + res.board.name : res.error, !res.ok);
    };
    reader.onerror = function () { showMessage("Could not read that file.", true); };
    reader.readAsText(file);
    e.target.value = "";
  });
  el("searchInput").addEventListener("input", function (e) { filters.search = e.target.value.trim(); render(); });
  el("labelFilter").addEventListener("change", function (e) { filters.label = e.target.value; render(); });
  el("priorityFilter").addEventListener("change", function (e) { filters.priority = e.target.value; render(); });
  el("clearFiltersBtn").addEventListener("click", function () {
    filters = { search: "", label: "", priority: "" };
    el("searchInput").value = ""; el("priorityFilter").value = "";
    render();
  });
  el("addColumnBtn").addEventListener("click", function () {
    var res = addColumn(el("newColumnInput").value);
    if (!res.ok) { showMessage(res.error, true); return; }
    el("newColumnInput").value = "";
    showMessage("Column added: " + res.column.title);
  });
  el("newColumnInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") el("addColumnBtn").click();
  });

  var boardEl = el("board");
  boardEl.addEventListener("click", function (e) {
    var cardEl = e.target.closest ? e.target.closest(".card") : null;
    var colEl = e.target.closest ? e.target.closest(".column") : null;
    var actBtn = e.target.closest ? e.target.closest("[data-act]") : null;
    var colBtn = e.target.closest ? e.target.closest("[data-col-act]") : null;
    if (actBtn && cardEl) {
      var columnId = cardEl.getAttribute("data-column-id");
      var cardId = cardEl.getAttribute("data-card-id");
      var act = actBtn.getAttribute("data-act");
      if (act === "edit") openCardModal(columnId, cardId);
      else if (act === "delete") {
        if (window.confirm("Delete this card?")) {
          var res = deleteCard(columnId, cardId);
          showMessage(res.ok ? "Card deleted." : res.error, !res.ok);
        }
      } else if (act === "left" || act === "right") {
        var mv = moveCardBy(columnId, cardId, act === "left" ? -1 : 1);
        if (!mv.ok) showMessage(mv.error, true);
      }
      return;
    }
    if (colBtn && colEl) {
      var cId = colEl.getAttribute("data-column-id");
      var cAct = colBtn.getAttribute("data-col-act");
      if (cAct === "add-card") openCardModal(cId, null);
      else if (cAct === "left") moveColumn(cId, -1);
      else if (cAct === "right") moveColumn(cId, 1);
      else if (cAct === "rename") {
        var col = findColumn(activeBoard(), cId);
        openPrompt("Rename column", "Column name", col ? col.title : "", function (name) {
          var res = renameColumn(cId, name);
          return res.ok ? null : res.error;
        });
      } else if (cAct === "delete") {
        var col2 = findColumn(activeBoard(), cId);
        var warn = col2 && col2.cards.length
          ? 'Delete column "' + col2.title + '" and its ' + col2.cards.length + " card(s)?"
          : 'Delete column "' + (col2 ? col2.title : "") + '"?';
        if (window.confirm(warn)) {
          var del = deleteColumn(cId);
          showMessage(del.ok ? "Column deleted." : del.error, !del.ok);
        }
      }
    }
  });

  /* Drag and drop */
  boardEl.addEventListener("dragstart", function (e) {
    var cardEl = e.target.closest ? e.target.closest(".card") : null;
    if (!cardEl) return;
    dragInfo = { columnId: cardEl.getAttribute("data-column-id"), cardId: cardEl.getAttribute("data-card-id") };
    cardEl.classList.add("dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", dragInfo.cardId); } catch (err) { /* older browsers */ }
    }
  });
  boardEl.addEventListener("dragend", function () {
    dragInfo = null;
    boardEl.querySelectorAll(".column.drag-over").forEach(function (c) { c.classList.remove("drag-over"); });
    boardEl.querySelectorAll(".card.dragging").forEach(function (c) { c.classList.remove("dragging"); });
  });
  boardEl.addEventListener("dragover", function (e) {
    var colEl = e.target.closest ? e.target.closest(".column") : null;
    if (!colEl || !dragInfo) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    boardEl.querySelectorAll(".column.drag-over").forEach(function (c) {
      if (c !== colEl) c.classList.remove("drag-over");
    });
    colEl.classList.add("drag-over");
  });
  boardEl.addEventListener("drop", function (e) {
    var colEl = e.target.closest ? e.target.closest(".column") : null;
    if (!colEl || !dragInfo) return;
    e.preventDefault();
    var toColumnId = colEl.getAttribute("data-column-id");
    /* Insert before the card under the pointer, else at end */
    var overCard = e.target.closest ? e.target.closest(".card") : null;
    var toIndex;
    if (overCard && overCard.getAttribute("data-card-id") !== dragInfo.cardId) {
      var toCol = findColumn(activeBoard(), toColumnId);
      toIndex = toCol.cards.findIndex(function (c) { return c.id === overCard.getAttribute("data-card-id"); });
      if (toIndex < 0) toIndex = undefined;
    }
    var res = moveCard(dragInfo.columnId, dragInfo.cardId, toColumnId, toIndex);
    dragInfo = null;
    if (!res.ok) showMessage(res.error, true);
  });

  el("saveCardBtn").addEventListener("click", saveCardFromModal);
  el("cancelCardBtn").addEventListener("click", closeCardModal);
  el("deleteCardBtn").addEventListener("click", function () {
    if (!editing || !editing.cardId) return;
    if (!window.confirm("Delete this card?")) return;
    var res = deleteCard(editing.columnId, editing.cardId);
    closeCardModal();
    showMessage(res.ok ? "Card deleted." : res.error, !res.ok);
  });
  el("cardModal").addEventListener("click", function (e) { if (e.target === el("cardModal")) closeCardModal(); });
  el("promptModal").addEventListener("click", function (e) { if (e.target === el("promptModal")) closePrompt(); });
  el("promptCancelBtn").addEventListener("click", closePrompt);
  el("promptOkBtn").addEventListener("click", function () {
    if (!promptCallback) { closePrompt(); return; }
    var err = promptCallback(el("promptInput").value);
    if (err) { el("promptError").textContent = err; return; }
    closePrompt();
  });
  el("promptInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") el("promptOkBtn").click();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeCardModal(); closePrompt(); }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

/* Exposed for automated double-check tests */
window.KanbanApp = {
  getState: function () { return state; },
  activeBoard: activeBoard,
  addBoard: addBoard, renameBoard: renameBoard, deleteBoard: deleteBoard,
  addColumn: addColumn, renameColumn: renameColumn, deleteColumn: deleteColumn, moveColumn: moveColumn,
  addCard: addCard, updateCard: updateCard, deleteCard: deleteCard,
  moveCard: moveCard, moveCardBy: moveCardBy,
  boardStats: boardStats, isOverdue: isOverdue,
  exportJSON: exportJSON, importJSON: importJSON,
  setFilters: function (f) { filters = Object.assign({ search: "", label: "", priority: "" }, f || {}); render(); },
  STORAGE_KEY: STORAGE_KEY
};
