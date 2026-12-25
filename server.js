// 154 Kanban Project Manager - Express backend
// Built by MITHAIGHAR TOUFIQ
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();
const bad = (res, msg) => res.status(400).json({ error: msg });
const notFound = (res, what) => res.status(404).json({ error: what + ' not found' });
const conflict = (res, msg) => res.status(409).json({ error: msg });
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

function makeCard(fields) {
  return {
    id: uid(),
    title: fields.title.trim(),
    description: typeof fields.description === 'string' ? fields.description : '',
    labels: Array.isArray(fields.labels) ? fields.labels.filter(isNonEmptyString).map((l) => l.trim()) : [],
    priority: PRIORITIES.includes(fields.priority) ? fields.priority : 'medium',
    dueDate: typeof fields.dueDate === 'string' && fields.dueDate ? fields.dueDate : null,
    assignee: typeof fields.assignee === 'string' ? fields.assignee.trim() : '',
    checklist: Array.isArray(fields.checklist)
      ? fields.checklist
          .filter((i) => i && isNonEmptyString(i.text))
          .map((i) => ({ id: uid(), text: i.text.trim(), done: Boolean(i.done) }))
      : [],
    createdAt: now(),
    updatedAt: now(),
  };
}

function seed() {
  const todo = { id: uid(), name: 'To Do', cards: [] };
  const doing = { id: uid(), name: 'In Progress', cards: [] };
  const done = { id: uid(), name: 'Done', cards: [] };
  todo.cards.push(makeCard({ title: 'Design landing page', description: 'Hero, features and pricing sections', labels: ['design'], priority: 'high', assignee: 'Toufiq' }));
  todo.cards.push(makeCard({ title: 'Write API docs', labels: ['docs'], priority: 'low' }));
  doing.cards.push(makeCard({
    title: 'Build REST API', description: 'Boards, columns and cards endpoints', labels: ['backend'], priority: 'urgent', assignee: 'Toufiq',
    checklist: [{ text: 'Boards CRUD', done: true }, { text: 'Cards CRUD', done: false }, { text: 'Validation', done: false }],
  }));
  done.cards.push(makeCard({ title: 'Project setup', labels: ['setup'], priority: 'medium' }));
  return {
    boards: [{
      id: uid(), name: 'TOUSI Launch Board', createdAt: now(), updatedAt: now(),
      columns: [todo, doing, done],
    }],
  };
}

let db;
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); }
function load() {
  try {
    db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!db || !Array.isArray(db.boards)) throw new Error('bad shape');
  } catch {
    db = seed();
    save();
  }
}
load();

const findBoard = (id) => db.boards.find((b) => b.id === id);
function findCard(board, cardId) {
  for (const col of board.columns) {
    const idx = col.cards.findIndex((c) => c.id === cardId);
    if (idx !== -1) return { column: col, card: col.cards[idx], index: idx };
  }
  return null;
}
const boardSummary = (b) => ({
  id: b.id, name: b.name, createdAt: b.createdAt, updatedAt: b.updatedAt,
  columnCount: b.columns.length,
  cardCount: b.columns.reduce((n, c) => n + c.cards.length, 0),
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: '154-kanban-project-manager', boards: db.boards.length, time: now() });
});

// ---- Boards ----
app.get('/api/boards', (req, res) => res.json(db.boards.map(boardSummary)));

app.post('/api/boards', (req, res) => {
  const { name } = req.body || {};
  if (!isNonEmptyString(name)) return bad(res, 'name is required and must be a non-empty string');
  if (db.boards.some((b) => b.name.toLowerCase() === name.trim().toLowerCase())) {
    return conflict(res, 'A board with this name already exists');
  }
  const board = {
    id: uid(), name: name.trim(), createdAt: now(), updatedAt: now(),
    columns: ['To Do', 'In Progress', 'Done'].map((n) => ({ id: uid(), name: n, cards: [] })),
  };
  db.boards.push(board);
  save();
  res.status(201).json(board);
});

app.get('/api/boards/:id', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  res.json(board);
});

app.put('/api/boards/:id', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const { name } = req.body || {};
  if (!isNonEmptyString(name)) return bad(res, 'name is required and must be a non-empty string');
  if (db.boards.some((b) => b.id !== board.id && b.name.toLowerCase() === name.trim().toLowerCase())) {
    return conflict(res, 'A board with this name already exists');
  }
  board.name = name.trim();
  board.updatedAt = now();
  save();
  res.json(board);
});

app.delete('/api/boards/:id', (req, res) => {
  const idx = db.boards.findIndex((b) => b.id === req.params.id);
  if (idx === -1) return notFound(res, 'Board');
  db.boards.splice(idx, 1);
  save();
  res.status(204).send();
});

app.get('/api/boards/:id/stats', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const doneNames = ['done', 'completed', 'complete', 'finished'];
  const today = new Date().toISOString().slice(0, 10);
  let total = 0, done = 0, overdue = 0, checkTotal = 0, checkDone = 0;
  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
  for (const col of board.columns) {
    const isDone = doneNames.includes(col.name.trim().toLowerCase());
    for (const card of col.cards) {
      total += 1;
      if (isDone) done += 1;
      if (!isDone && card.dueDate && card.dueDate < today) overdue += 1;
      if (byPriority[card.priority] !== undefined) byPriority[card.priority] += 1;
      checkTotal += card.checklist.length;
      checkDone += card.checklist.filter((i) => i.done).length;
    }
  }
  res.json({
    boardId: board.id, columnCount: board.columns.length, totalCards: total,
    doneCards: done, completionPercent: total ? Math.round((done / total) * 100) : 0,
    overdueCards: overdue, byPriority,
    checklist: { total: checkTotal, done: checkDone },
  });
});

// ---- Columns ----
app.post('/api/boards/:id/columns', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const { name } = req.body || {};
  if (!isNonEmptyString(name)) return bad(res, 'name is required and must be a non-empty string');
  if (board.columns.some((c) => c.name.toLowerCase() === name.trim().toLowerCase())) {
    return conflict(res, 'A column with this name already exists on this board');
  }
  const column = { id: uid(), name: name.trim(), cards: [] };
  board.columns.push(column);
  board.updatedAt = now();
  save();
  res.status(201).json(column);
});

app.put('/api/boards/:id/columns/:colId', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const column = board.columns.find((c) => c.id === req.params.colId);
  if (!column) return notFound(res, 'Column');
  const { name } = req.body || {};
  if (!isNonEmptyString(name)) return bad(res, 'name is required and must be a non-empty string');
  if (board.columns.some((c) => c.id !== column.id && c.name.toLowerCase() === name.trim().toLowerCase())) {
    return conflict(res, 'A column with this name already exists on this board');
  }
  column.name = name.trim();
  board.updatedAt = now();
  save();
  res.json(column);
});

app.delete('/api/boards/:id/columns/:colId', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const idx = board.columns.findIndex((c) => c.id === req.params.colId);
  if (idx === -1) return notFound(res, 'Column');
  board.columns.splice(idx, 1);
  board.updatedAt = now();
  save();
  res.status(204).send();
});

// ---- Cards ----
app.post('/api/boards/:id/columns/:colId/cards', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const column = board.columns.find((c) => c.id === req.params.colId);
  if (!column) return notFound(res, 'Column');
  const body = req.body || {};
  if (!isNonEmptyString(body.title)) return bad(res, 'title is required and must be a non-empty string');
  if (body.priority !== undefined && !PRIORITIES.includes(body.priority)) {
    return bad(res, 'priority must be one of: ' + PRIORITIES.join(', '));
  }
  if (body.labels !== undefined && !Array.isArray(body.labels)) return bad(res, 'labels must be an array');
  if (body.checklist !== undefined && !Array.isArray(body.checklist)) return bad(res, 'checklist must be an array');
  const card = makeCard(body);
  column.cards.push(card);
  board.updatedAt = now();
  save();
  res.status(201).json(card);
});

app.put('/api/boards/:id/cards/:cardId', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const found = findCard(board, req.params.cardId);
  if (!found) return notFound(res, 'Card');
  const body = req.body || {};
  if (body.title !== undefined && !isNonEmptyString(body.title)) return bad(res, 'title must be a non-empty string');
  if (body.priority !== undefined && !PRIORITIES.includes(body.priority)) {
    return bad(res, 'priority must be one of: ' + PRIORITIES.join(', '));
  }
  if (body.labels !== undefined && !Array.isArray(body.labels)) return bad(res, 'labels must be an array');
  if (body.checklist !== undefined && !Array.isArray(body.checklist)) return bad(res, 'checklist must be an array');

  const card = found.card;
  if (body.title !== undefined) card.title = body.title.trim();
  if (body.description !== undefined) card.description = String(body.description);
  if (body.labels !== undefined) card.labels = body.labels.filter(isNonEmptyString).map((l) => l.trim());
  if (body.priority !== undefined) card.priority = body.priority;
  if (body.dueDate !== undefined) card.dueDate = body.dueDate || null;
  if (body.assignee !== undefined) card.assignee = String(body.assignee).trim();
  if (body.checklist !== undefined) {
    card.checklist = body.checklist
      .filter((i) => i && isNonEmptyString(i.text))
      .map((i) => ({ id: i.id || uid(), text: i.text.trim(), done: Boolean(i.done) }));
  }

  // Optional move to another column (appended, or at body.position if given)
  if (body.columnId !== undefined && body.columnId !== found.column.id) {
    const target = board.columns.find((c) => c.id === body.columnId);
    if (!target) return notFound(res, 'Target column');
    found.column.cards.splice(found.index, 1);
    const pos = Number.isInteger(body.position)
      ? Math.max(0, Math.min(body.position, target.cards.length))
      : target.cards.length;
    target.cards.splice(pos, 0, card);
  }

  card.updatedAt = now();
  board.updatedAt = now();
  save();
  res.json(card);
});

app.delete('/api/boards/:id/cards/:cardId', (req, res) => {
  const board = findBoard(req.params.id);
  if (!board) return notFound(res, 'Board');
  const found = findCard(board, req.params.cardId);
  if (!found) return notFound(res, 'Card');
  found.column.cards.splice(found.index, 1);
  board.updatedAt = now();
  save();
  res.status(204).send();
});

app.use('/api', (req, res) => notFound(res, 'Route'));
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return bad(res, 'Invalid JSON body');
  return next(err);
});

app.listen(PORT, () => {
  console.log('154-kanban-project-manager listening on http://localhost:' + PORT);
});
