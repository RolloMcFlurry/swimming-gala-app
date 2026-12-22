# SwimGala Timer

A zero-dependency local web app for capturing swimming gala race times, calculating Speeding Tickets (ST), finishing orders, points, live running team totals, and verifying Judges' finishing orders with discrepancy detection.

## How to Run

1. **Direct Open (No Server Needed):** Double-click `index.html` to open it straight in Edge, Chrome, or Firefox. All gala data is saved automatically in your browser's `localStorage`.
2. **Optional Local Web Server (Windows PowerShell):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\start-server.ps1
   ```
   Opens `http://localhost:8080/` in your default browser.
3. **Run Scoring Engine Unit Tests:** Open `tests.html` in your browser to run the automated scoring and discrepancy test suite.

## Features

- **Gala Setup**: Create galas with name, date, up to **8 teams**, up to **8 lanes** (assigning teams to one or more lanes, with optional per-race lane overrides), and up to **60 races** with stroke, distance, and Speeding Ticket time (`MM:SS.ms`).
- **Live Race Capture**: Enter times in `MM:SS.ms` format (or digits only without separators, e.g. `012436` → `01:24.36`, `23546` → `02:35.46`, `3425` → `00:34.25`), flag **NS** (Non Starter) or **DQ** (Disqualified with custom explanation text), with automatic **Speeding Ticket (ST)** detection, finishing order, and points calculation.
- **Running Team Totals**: Live auto-updating team standings sidebar visible while capturing races, plus a full **Standings & Logs** tab with race-by-race points matrix, ST log, DQ log, CSV/JSON export, and print view.
- **Judges Review & Discrepancies**: Enter Judges' finishing order for any completed race (via quick-tap wall order or dropdowns), apply the same ST/DQ/points logic, highlight any discrepancies between Timekeepers and Judges, and edit race times directly to immediately recalculate everything.
