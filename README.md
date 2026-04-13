# StockSense — AI-Powered Portfolio Analytics for Indian Retail Investors

A full-stack platform that imports your **Groww** holdings, values them live from the
NSE (via `yfinance`), and layers on AI chat (Google Gemini), quant analytics
(Portfolio Beta vs Nifty 50, correlation matrix), a portfolio health score,
tax-loss harvesting suggestions, a technical-signal watchlist, and a live market
news feed — all in a Bloomberg-inspired dark UI.

```
Backend : Python 3.11 · FastAPI · async SQLAlchemy 2.0 · asyncpg · APScheduler · yfinance · pandas/numpy · Gemini
Frontend: React 18 · TypeScript · Vite · Tailwind CSS · Recharts · Zustand · Axios
Database: PostgreSQL
Deploy  : Docker + docker-compose (also runs natively on macOS)
```

---

## Table of Contents
1. [What's in the box](#1-whats-in-the-box)
2. [Two ways to run it](#2-two-ways-to-run-it)
3. [Path A — Docker (easiest)](#3-path-a--docker-easiest-recommended-first-run)
4. [Path B — Run natively on your M3 MacBook Air](#4-path-b--run-natively-on-your-m3-macbook-air)
5. [Getting a free Gemini API key](#5-getting-a-free-gemini-api-key)
6. [Using the app](#6-using-the-app)
7. [Exporting your real holdings from Groww](#7-exporting-your-real-holdings-from-groww)
8. [API reference](#8-api-reference)
9. [Troubleshooting (M-series specific)](#9-troubleshooting-m-series-specific)
10. [Project structure](#10-project-structure)

---

## 1. What's in the box

- **Portfolio engine** — parses a Groww CSV, maps company names to NSE tickers
  (e.g. `Reliance Industries → RELIANCE.NS`), fetches live prices, computes invested
  value, current value, and P&L.
- **AI layer** — Gemini 1.5, grounded on *your* live holdings, with a strict prompt
  that refuses personalised buy/sell advice.
- **Analytics** — 0–100 health score, tax-loss harvesting (STCG/LTCG aware),
  Portfolio Beta vs `^NSEI`, and a correlation matrix heatmap.
- **Data layer** — market news from Indian RSS feeds, a background job that refreshes
  prices every 15 minutes, and a watchlist with Strong Buy/Sell signals from the
  50-day moving average.
- A **sample CSV** at `backend/sample_data/groww_sample.csv` so you can test
  immediately without your own data.

> ⚠️ **Disclaimer**: This is an educational/portfolio project. It is **not** investment
> advice and is not affiliated with Groww, SEBI, or any broker.

---

## 2. Two ways to run it

| | Path A: Docker | Path B: Native |
|---|---|---|
| Effort | Lowest (one command) | More steps |
| Installs needed | Docker Desktop only | Python, Node, PostgreSQL |
| Best for | Just seeing it run | Developing / editing code |

**For your first run, use Path A.** If you want to actively edit the code with hot
reload, use Path B.

> Your machine: M3 MacBook Air (Apple Silicon, arm64). All instructions below are
> tested for that. You confirmed `python3` and `pip3` work — we use those exact commands.

---

## 3. Path A — Docker (easiest, recommended first run)

### Step A1 — Install Docker Desktop
1. Go to <https://www.docker.com/products/docker-desktop/>.
2. Download **Docker Desktop for Mac with Apple silicon** (NOT the Intel build).
3. Open the `.dmg`, drag Docker to Applications, launch it.
4. Wait until the whale icon in the menu bar stops animating (Docker is "running").
5. Verify in Terminal:
   ```bash
   docker --version
   docker compose version
   ```
   Both should print a version. If `docker compose` (with a space) isn't found, your
   Docker is old — update it; modern Docker uses `docker compose`, not `docker-compose`.

### Step A2 — Open the project folder in Terminal
Unzip the project, then:
```bash
cd ~/Downloads/stocksense    # adjust to wherever you unzipped it
ls                            # you should see docker-compose.yml, backend/, frontend/
```

### Step A3 — (Optional) add your Gemini key
The app runs fine without AI, but to enable the AI Chat tab:
```bash
cp .env.example .env
open -e .env                 # opens in TextEdit
```
Paste your key after `GEMINI_API_KEY=` (see [Section 5](#5-getting-a-free-gemini-api-key)),
save, and close. Without a key the AI tab will simply show a "not configured" message.

### Step A4 — Build and start everything
```bash
docker compose up --build
```
This builds three containers (Postgres, FastAPI backend, Nginx-served frontend).
**The first build takes 5–10 minutes** (downloading Python/Node images and compiling
pandas/numpy). Subsequent starts take seconds.

You'll know it's ready when you see logs like:
```
stocksense_backend  | ... Scheduler started: refreshing prices every 15 minutes.
stocksense_backend  | ... Application startup complete.
stocksense_frontend | ... start worker process
```

### Step A5 — Open the app
- **Frontend (the app):** <http://localhost:3000>
- **Backend API docs (Swagger):** <http://localhost:8000/docs>

### Step A6 — Stop / restart
- Stop: press `Ctrl + C` in the terminal, then `docker compose down`.
- Wipe the database too (start fresh): `docker compose down -v`.
- Start again later: `docker compose up` (no `--build` needed unless code changed).

---

## 4. Path B — Run natively on your M3 MacBook Air

This runs the backend and frontend directly on macOS with hot reload. You'll need
Homebrew, Python 3.11, Node, and PostgreSQL.

### Step B1 — Install Homebrew (if you don't have it)
Check first:
```bash
brew --version
```
If "command not found", install it:
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```
After it finishes, it prints two `echo ... >> ~/.zprofile` lines and an `eval` line —
**run exactly those commands it shows you** so `brew` is on your PATH. Then:
```bash
brew --version    # should now work
```

### Step B2 — Install PostgreSQL, Python 3.11, and Node
```bash
brew install postgresql@16 python@3.11 node
brew services start postgresql@16     # starts Postgres and keeps it running
```
Verify:
```bash
python3 --version    # expect 3.11.x (or your system 3.x — see note below)
pip3 --version
node --version       # expect v20+ or v22+
psql --version       # expect 16.x
```

> **Note on Python version:** the project targets 3.11 but works on 3.11/3.12/3.13.
> If `python3` points to a different 3.x that's fine. If you specifically want 3.11,
> use `python3.11` in place of `python3` in the venv step below.

> **PATH note:** if `psql` isn't found after install, add it to your shell:
> ```bash
> echo 'export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"' >> ~/.zshrc
> source ~/.zshrc
> ```
> (`/opt/homebrew` is the Apple-Silicon Homebrew prefix.)

### Step B3 — Create the database and user
Postgres on Homebrew creates a superuser named after your macOS username. Create the
app's database and role:
```bash
psql postgres -c "CREATE USER stocksense WITH PASSWORD 'stocksense';"
psql postgres -c "CREATE DATABASE stocksense OWNER stocksense;"
```
Verify you can connect:
```bash
psql "postgresql://stocksense:stocksense@localhost:5432/stocksense" -c "\conninfo"
```
You should see "You are connected to database stocksense". Type `\q` to exit if it
drops you into a prompt.

### Step B4 — Set up and run the BACKEND
Open a terminal tab and:
```bash
cd ~/Downloads/stocksense/backend

# 1. Create an isolated Python environment
python3 -m venv .venv
source .venv/bin/activate          # your prompt now shows (.venv)

# 2. Install dependencies
pip3 install --upgrade pip
pip3 install -r requirements.txt    # takes a few minutes (pandas/numpy build)

# 3. Configure environment
cp .env.example .env
# Open .env and (optionally) paste your GEMINI_API_KEY. The DATABASE_URL is already
# set to localhost, which is correct for native running.
open -e .env

# 4. Run the API with hot reload
uvicorn app.main:app --reload --port 8000
```
Leave this running. You should see "Application startup complete." and
"Seeded demo user". Test it in a browser: <http://localhost:8000/docs>.

> The first launch creates all tables automatically and runs one price fetch. If
> `yfinance` is rate-limited momentarily, prices may show as 0 — click **Refresh** in
> the UI or wait for the 15-minute auto-refresh.

### Step B5 — Set up and run the FRONTEND
Open a **second** terminal tab (keep the backend running in the first):
```bash
cd ~/Downloads/stocksense/frontend

# 1. Install dependencies
npm install

# 2. (Optional) configure API base — default already proxies /api to :8000
cp .env.example .env

# 3. Start the dev server
npm run dev
```
Vite prints a local URL, usually:
```
➜  Local:   http://localhost:5173/
```
Open <http://localhost:5173>. The Vite dev server proxies all `/api` calls to the
backend on `:8000`, so there are no CORS issues.

### Step B6 — Stopping
- In each terminal tab press `Ctrl + C`.
- To stop Postgres later: `brew services stop postgresql@16`.

---

## 5. Getting a free Gemini API key

The AI Chat feature uses Google Gemini. Without a key everything else works; the AI
tab just shows a "not configured" notice.

1. Go to <https://aistudio.google.com/app/apikey> and sign in with a Google account.
2. Click **Create API key** → **Create API key in new project**.
3. Copy the key (a long string starting with `AIza...`).
4. Paste it into your `.env`:
   - **Docker:** the root `stocksense/.env` → `GEMINI_API_KEY=AIza...`
   - **Native:** `backend/.env` → `GEMINI_API_KEY=AIza...`
5. Restart the backend (Docker: `docker compose up`; native: stop and re-run uvicorn).

The default model is `gemini-1.5-flash` (fast, free-tier friendly). You can change it
to `gemini-1.5-pro` in the same `.env`.

---

## 6. Using the app

1. **Dashboard** → click **Import Groww CSV**. To test right now, select the included
   `backend/sample_data/groww_sample.csv`. The table fills with live prices and P&L.
2. **Analytics** → see the sector donut and health breakdown. Click **Compute
   (1y history)** to calculate Portfolio Beta vs Nifty 50 and the correlation heatmap
   (this downloads a year of data and takes ~10–20 seconds). Tax-loss harvesting
   candidates appear automatically.
3. **AI Chat** → ask things like "Summarise my diversification" or "Explain my biggest
   loser" (needs a Gemini key).
4. **Watchlist** → type a ticker like `TCS` and add it; you get a Strong Buy/Sell signal
   from the 50-day MA.
5. **Market News** → live Indian market headlines.

The status bar at the top shows whether the backend is connected and whether AI is active.

---

## 7. Exporting your real holdings from Groww

1. Open the **Groww app** or web → **Stocks** → your **Holdings**.
2. Look for **Download / Export** (often under a download icon or "More").
3. Export as **CSV**.
4. Import that file on the Dashboard.

The parser is flexible about column names — it accepts variations like
`Stock Name` / `Instrument Name` / `Company Name`, a `Quantity`/`Qty` column, and an
optional `Average buy price`. If a stock isn't in the built-in name→ticker map, it
falls back to `NAME.NS`; you can extend the map in
`backend/app/services/portfolio_service.py` (`NAME_TO_TICKER`).

---

## 8. API reference

Interactive docs at <http://localhost:8000/docs>. Key endpoints (all under `/api`):

| Method | Path | Purpose |
|---|---|---|
| POST | `/portfolio/import` | Upload Groww CSV (multipart `file`) |
| GET | `/dashboard` | Summary, holdings, sector mix, health score |
| POST | `/portfolio/refresh` | Force a live price refresh |
| GET | `/analytics/tax-harvesting` | Loss-harvesting candidates |
| GET | `/analytics/quant` | Portfolio beta + correlation matrix |
| POST | `/ai/chat` | `{ "query": "..." }` → grounded Gemini answer |
| GET/POST/DELETE | `/watchlist` | Manage watchlist + signals |
| GET | `/news` | Market news feed |
| GET | `/health` | Backend + AI status |

---

## 9. Troubleshooting (M-series specific)

**`docker compose` says "command not found"** — Update Docker Desktop. Old installs only
have the hyphenated `docker-compose`; modern ones use `docker compose`.

**Port already in use (5432 / 8000 / 5173 / 3000)** — Something else is using the port.
Find and stop it, e.g. `lsof -i :8000` then `kill <PID>`. For Postgres conflicts in
Docker, you may already have a local Postgres on 5432; either stop it
(`brew services stop postgresql@16`) or change the host port in `docker-compose.yml`.

**`pip3 install` fails building pandas/numpy** — Make sure Xcode command-line tools are
present: `xcode-select --install`. The pinned versions ship prebuilt arm64 wheels, so
this is rare on Python 3.11–3.13.

**`asyncpg` connection refused** — Postgres isn't running or the DB/user wasn't created.
Re-check Step B3 and `brew services list` (postgresql@16 should be "started").

**Prices show as 0 / "No Data"** — `yfinance` pulls from Yahoo Finance and is
occasionally rate-limited or blocked on flaky networks. Click **Refresh**, wait a
minute, and retry. Indian markets are also closed on weekends/holidays — last close is
used then.

**AI tab says "not configured"** — You haven't set `GEMINI_API_KEY`, or you set it in
the wrong `.env` (Docker uses the *root* `.env`; native uses `backend/.env`). Restart
the backend after editing.

**Frontend loads but everything is empty / "Backend offline"** — The backend isn't
running on `:8000`, or you opened the Vite URL without starting uvicorn. Start the
backend first.

**Want to reset all data** — Docker: `docker compose down -v`. Native: 
`psql postgres -c "DROP DATABASE stocksense;"` then recreate it (Step B3).

---

## 10. Project structure

```
stocksense/
├── docker-compose.yml          # Postgres + backend + frontend
├── .env.example                # root env for docker-compose (Gemini key, etc.)
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env.example
│   ├── sample_data/groww_sample.csv
│   └── app/
│       ├── main.py             # FastAPI app, lifespan, CORS, seed, scheduler start
│       ├── config.py           # env-driven settings
│       ├── database.py         # async engine/session, init_db
│       ├── models.py           # User, Portfolio, Holding, Watchlist
│       ├── schemas.py          # Pydantic request/response models
│       ├── scheduler.py        # APScheduler 15-min price refresh
│       ├── services/
│       │   ├── portfolio_service.py   # CSV parse, prices, metrics
│       │   ├── ai_service.py          # Gemini context + chat
│       │   ├── analytics_service.py   # health, tax, beta, correlation, signals
│       │   └── news_service.py        # RSS / NewsAPI
│       └── api/routes.py       # all REST endpoints
└── frontend/
    ├── Dockerfile              # Node build → Nginx serve
    ├── nginx.conf              # SPA + /api proxy
    ├── package.json, vite.config.ts, tsconfig*.json, tailwind.config.js
    └── src/
        ├── App.tsx             # layout + view switching
        ├── store/store.ts      # Zustand state
        ├── api/client.ts       # Axios client
        ├── utils.ts, types.ts
        └── components/
            ├── Sidebar.tsx
            ├── Dashboard.tsx
            ├── AIChat.tsx
            ├── AnalyticsView.tsx
            ├── Watchlist.tsx
            └── NewsFeed.tsx
```

Demo login is seeded automatically (`demo@stocksense.local`). The app is single-user
out of the box; the `User` model and password hashing are in place so you can layer on
real auth later.



















