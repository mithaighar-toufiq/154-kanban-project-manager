# #154 Kanban Project Manager

**Level:** Advanced · **Series:** TOUSI 280 Projects (#153–200 Advanced block)

A full Kanban board application that runs entirely in the browser — multiple
boards, columns, rich cards, drag-and-drop, filters, live stats and JSON
export/import. No server, no account, no build step.

## How to run

Double-click `index.html` (works from `file://`, fully offline).
No CDN, no external fonts or assets — just `index.html`, `style.css`, `script.js`.

## Features

- **Multiple boards** — create, rename, delete, switch from the top bar.
- **Columns** — add, rename, delete, reorder left/right; card count badge per column.
- **Cards** — title, description, labels, priority (low/medium/high/urgent),
  due date, assignee, and a checklist with progress bar.
- **Drag-and-drop** cards between columns (drop position respected), plus
  left/right move buttons as a keyboard/touch-friendly fallback.
- **Search & filters** — live search across title/description/assignee/labels,
  filter by label and by priority, with a "showing X of Y" indicator.
- **Stats bar** — total cards, completion % (cards in a Done/Completed column),
  overdue count (past due date and not done, highlighted red on the card),
  checklist progress, column count.
- **Persistence** — everything auto-saves to `localStorage`; reload and your
  boards are exactly as you left them. A sample "TOUSI Launch Board" is seeded
  on first run.
- **Export / Import JSON** — download the active board as JSON, or import a
  previously exported board (validated and sanitized on import; invalid files
  are rejected with a clear error).
- **Validation** — empty board/column/card titles are rejected; all user text
  is HTML-escaped before rendering (no script injection via card titles).
- Responsive layout with horizontal board scrolling on small screens.

## Architecture

- `index.html` — semantic layout: top bar (board controls), toolbar
  (search/filters), stats bar, board area, card-editor and prompt modals.
- `style.css` — warm paper/ink theme with deep-teal accents, priority
  color-coding via card left borders, no gradients-as-decoration.
- `script.js` — single state object `{ boards, activeBoardId }`, pure core
  operations (`addBoard`, `addCard`, `moveCard`, `boardStats`, …) separated
  from rendering; event delegation for all board clicks; HTML5 drag-and-drop
  with drop-index calculation; `window.KanbanApp` exposes the core API for
  automated testing.

## Honest limits

- **Local only.** Data lives in one browser's `localStorage` — no multi-user
  sync, no accounts, no real-time collaboration. Clearing browser data or
  switching browsers loses the boards unless you export JSON first.
- Drag-and-drop uses the HTML5 API, which is mouse-first; on touch devices
  use the left/right buttons on each card instead.
- Completion % counts cards in columns named Done/Completed/Complete/Finished.
- This is a front-end application; a production version would need a backend
  (e.g. Node + WebSockets) for shared boards — the JSON export format is the
  natural payload for such an API.

## Credit

Built by MITHAIGHAR TOUFIQ
