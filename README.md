# dadabase

Self-host a web interface to browse tables, edit rows, and run SQL against databases such as Postgres, MySQL, SQLite, and LibSQL.

![Rows of an orders table in the spreadsheet grid](docs/assets/table-grid.png)

| SQL editor with a query result                              | Schema map of the same database                               |
| ----------------------------------------------------------- | ------------------------------------------------------------- |
| ![SQL editor with a query result](docs/assets/sql-editor.png) | ![ER diagram of four related tables](docs/assets/schema-map.png) |

<sub>Screenshots use a small demo SQLite shop database (customers, orders, order items, products, categories).</sub>

## Quick start

```bash
pnpm install
pnpm migrate      # creates ./app.db (saved connections, query history)
pnpm dev          # http://127.0.0.1:3005
```

For a production-shaped local run, use `pnpm build && pnpm start`; it serves on
`http://127.0.0.1:3006` and includes the MCP endpoint in the same server.

The app DB defaults to `./app.db`. To keep it elsewhere, set `DB_URL` for both
`pnpm migrate` and the server:

```env
DB_URL=file:./app.db
```

To try it, open the app in your browser, connect to a test database, then pick a table in the sidebar. Browse its rows or open the SQL editor to run a query.

The AI assistant is optional. Its provider key is saved in browser storage and sent to the dadabase server with chat requests so the server can call the provider. Use only a server you trust.

## Use cases

### See what a row points to, and what points to it

An order row only shows `customer_id = 10`; finding the customer and the order's items usually means two more queries or two more tabs.
Expand any row to list its outgoing foreign keys and the tables that reference it, and tick them to load the related rows underneath, side by side.

![An order row expanded to show its customer and its three order items](docs/assets/related-rows.png)

### Join tables by following foreign keys

Writing the `JOIN … ON` clauses for `order_items → orders → products` by hand is slow and easy to get wrong.
Pick relationships from the table's foreign keys; each join adds the next hop (here `orders → customers` and `products → categories`) and shows the SQL it generates, while the grid below updates.

![Join builder on order_items with orders and products joined and the generated SQL](docs/assets/join-tables.png)

### Know what a delete will take with it

Deleting a parent row can silently cascade through several tables.
Before deleting, Dadabase walks the foreign keys and counts the rows each cascade would remove, level by level, and suggests a safe delete order.

![Delete confirmation listing 14 orders and 30 order items that would cascade](docs/assets/cascade-delete.png)

### Edit a folder of CSV files like a database

Spreadsheet exports get edited in a text editor or re-imported into a scratch database.
Point a connection at a `.csv` file or a folder: each file becomes a table (types inferred by DuckDB), edits stay in memory, and **Save to file** writes them back, keeping a `.bak` of the previous version.

![A suppliers.csv table with one unsaved change and a Save to file button](docs/assets/csv-folder.png)

### Let an agent query your database without letting it write

Giving a coding agent a database URL also gives it `DELETE`.
The built-in [MCP server](#mcp) runs reads directly and withholds every write until the call carries `approved: true`; read-only connections refuse writes either way. Two calls against the demo database (output trimmed):

```jsonc
// query_database { "sql": "SELECT status, COUNT(*) AS orders FROM orders GROUP BY status ORDER BY orders DESC" }
{ "ok": true, "result": { "columns": ["status", "orders"], "rowCount": 4, "rows": [{ "status": "delivered", "orders": 19 }, …] } }

// query_database { "sql": "DELETE FROM orders WHERE status = 'refunded'" }
{ "ok": false, "needsApproval": true, "message": "Mutation withheld. Call again with approved=true after user confirmation." }
```

### Run or explain one statement at a time

A scratchpad with several statements makes Run ambiguous: the whole script may run when only one query was meant.
Dadabase splits the script as you type and puts its own **Run** and **Explain** strip above each statement, so you can run or explain exactly the one you mean and leave the rest untouched.

![Two statements in the SQL editor, each with its own Run and Explain strip](docs/assets/sql-statements.png)

## Scripts

| Command                     | Purpose                                    |
| --------------------------- | ------------------------------------------ |
| `pnpm dev`                  | Vite + TanStack Start on `127.0.0.1:3005`  |
| `pnpm build` / `pnpm start` | Production build + serve                   |
| `pnpm typecheck`            | `tsgo --noEmit`                            |
| `pnpm check`                | oxlint (type-aware); does **not** auto-fix |
| `pnpm test:run`             | Vitest unit/integration                    |
| `pnpm test:e2e`             | Playwright BDD features                    |

## Features

### Connections

- Postgres / MySQL / SQLite / LibSQL URLs
- DuckDB database files (embedded analytics engine)
- CSV files as editable databases (single `.csv` file or a directory of `*.csv`)
- Optional SSL mode + SSH tunnel markers on the URL
- Read-only mode (`dadabase_readonly`) blocks mutations
- Sidebar: databases → schemas → tables with filter

### CSV connections

- Each `*.csv` file becomes a table; column types are inferred by DuckDB's
  `read_csv_auto` (full-scan, UTF-8 / comma-delimited)
- Edits apply to an in-memory table — nothing touches your file until you press
  **Save to file** in the rows view
- Save writes atomically: previous file version is kept once as `<name>.csv.bak`
- Size guidance: total data ≥ 100 MB shows a warning at connect time; above 1 GB
  the connection is refused by default (the embedded engine holds roughly the
  uncompressed data in RAM)

### Data browsing & editing

- Paginated rows, column sort / nulls order, client-side JS filter
- Spreadsheet-style cell ranges, copy/paste, fill, and Shift-click row selection
- Inline cell edit + pending edits bar
- Row editor sheet (incl. JSON/JSONB Monaco)
- Paste TSV/CSV rows with confirm dialog
- Bulk delete with cascade preview / dependent counts
- Foreign-key lookup selects + quick references drawer
- Relationship explorer / related-row subtables
- Join-tables dialog (multi-table query building)

### SQL editor

- Monaco SQL editor with completions + diagnostics
- Multi-statement scripts; per-statement Run/Explain zones
- Explain plan drawer, format, snippets, fullscreen
- Destructive-query confirm before write SQL
- Query result table/chart toggle with automatic numeric measure detection

### Schema tools

- Create / alter / drop via schema mutate sheet
- SQLite table rebuild for unsupported ALTER paths
- Index / FK mutate sheet
- Schema explorer + schema diff / migration SQL preview
- Database object browser for views, materialized views, routines, and triggers
- ER diagram with searchable tables, minimap, fit-to-view, and compact/all-column modes
- Database-wide data search across a bounded set of tables and columns
- Import data sheet

### AI assistant (BYOK)

- Natural-language → SQL using the **whole schema**
- Safe `LIMIT 100` unless the user asks otherwise (prompt + post-process)
- Apply / run generated SQL into the editor
- Index / query suggestions without a key

### Other

- Query history logger
- Command palette
- Zen mode, theme, export CSV/TSV/INSERT
- ER diagram layout helpers

### MCP

Dadabase exposes an approval-gated Model Context Protocol endpoint at
`http://127.0.0.1:3005/api/mcp` in development or
`http://127.0.0.1:3006/api/mcp` after `pnpm start`.

`pnpm build` also creates a production stdio server at `dist/mcp/stdio.js`.
Register it in your MCP client as a local command with `node` as the command,
arguments `["dist/mcp/stdio.js"]`, and this project as its working directory.
The stdio server reads the project `.env` in its working directory.

The endpoint uses Streamable HTTP, so an MCP client must initialize a session
with a POST request before calling `tools/list` or a tool. A browser GET to the
endpoint returns `400 MCP session not initialized.` by design; it is not a
server health check.

- list_connections lists saved connections with credentials masked
- add_connection and edit_connection manage saved connections; both require
  `approved: true` after the user asks for the change
- describe_schema returns tables and database objects
- query_database runs read-only SQL by default; writes require approved: true
  and are still blocked for read-only connections

Set DADABASE_MCP_TOKEN and send it as a Bearer token when the endpoint is
reachable by anything beyond the local machine. Set
DADABASE_MCP_ENABLED=false to disable both transports.

## Architecture (short)

- **UI**: TanStack Start / Router / Query / Table
- **Server fns**: TanStack `createServerFn` → Effect SQL (pg / mysql2 / libsql)
- **App DB**: Drizzle + LibSQL for saved connections
- **Pools**: `PoolCache` with optional lazy SSH tunnel (`ssh2` not on the default graph)

## Tests

- Unit/integration: `src/**/*.test.ts` (pglite / libsql; no live Vite SSR)
- E2E: `e2e/features/*.feature` against fixture SQLite (+ unreachable PG smoke)

```bash
pnpm test:run
pnpm test:e2e
```

## Docs map

| Area                      | Where to look                      |
| ------------------------- | ---------------------------------- |
| Connection security / SSH | `src/lib/connection-security.ts`   |
| Introspection + mutations | `src/server/introspection/`        |
| AI prompts / LIMIT        | `src/lib/ai/`                      |
| SQL editor zones          | `src/lib/sql-editor-view-zones.ts` |
| E2E fixtures              | `e2e/prepare-fixtures.mjs`         |
