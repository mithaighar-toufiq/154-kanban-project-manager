# 154 Kanban Project Manager - Backend

Built by MITHAIGHAR TOUFIQ

Real Node.js + Express backend for the Kanban Project Manager. Serves the
static frontend from `public/` and exposes a REST API for boards, columns and
cards. Data is stored in `data.json`, which is auto-created with seed data
(a "TOUSI Launch Board") on first run.

## How to run

```bash
npm install
npm start
```

Then open http://localhost:3000 in your browser.
Set a different port with the `PORT` environment variable, for example
`PORT=4000 npm start`.

Note: the bundled frontend in `public/` is the original browser app and keeps
its own state in `localStorage`. The REST API below is the server-side store
for integrations, testing, or wiring the UI to the backend.

## API endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| GET | `/api/boards` | List boards (summary with column/card counts) |
| POST | `/api/boards` | Create board `{ "name": "..." }` (default To Do / In Progress / Done columns) |
| GET | `/api/boards/:id` | Get one board with columns and cards |
| PUT | `/api/boards/:id` | Rename board |
| DELETE | `/api/boards/:id` | Delete board |
| GET | `/api/boards/:id/stats` | Totals, completion %, overdue, priority and checklist counts |
| POST | `/api/boards/:id/columns` | Add column `{ "name": "..." }` |
| PUT | `/api/boards/:id/columns/:colId` | Rename column |
| DELETE | `/api/boards/:id/columns/:colId` | Delete column (and its cards) |
| POST | `/api/boards/:id/columns/:colId/cards` | Add card (title required; optional description, labels, priority, dueDate, assignee, checklist) |
| PUT | `/api/boards/:id/cards/:cardId` | Update card; pass `columnId` (and optional `position`) to move it |
| DELETE | `/api/boards/:id/cards/:cardId` | Delete card |

Card priority must be one of `low`, `medium`, `high`, `urgent`.

## Errors

- `400` - validation failed (for example empty name/title, bad priority)
- `404` - board, column or card not found
- `409` - duplicate board name, or duplicate column name on the same board

## Files

- `server.js` - Express server and REST API
- `public/` - static frontend (index.html, style.css, script.js)
- `data.json` - JSON data store, auto-created on first run (gitignored)

Built by MITHAIGHAR TOUFIQ
