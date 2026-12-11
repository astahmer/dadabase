import { createClient } from "@libsql/client";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");
const tmpDir = path.join(__dirname, ".tmp");
const sampleDbPath = path.join(tmpDir, "sample.db");
const sampleNoFavoritesDbPath = path.join(tmpDir, "sample-no-favorites.db");
const appDbPath = path.join(tmpDir, "app.db");
const csvDir = path.join(tmpDir, "csv");
const peopleCsvPath = path.join(csvDir, "people.csv");
const pathsFile = path.join(tmpDir, "paths.json");
const migrationsDir = path.join(rootDir, "migrations");

async function ensureAppDb({ force = false, sampleDbPathForConnection } = {}) {
  mkdirSync(tmpDir, { recursive: true });

  if (existsSync(appDbPath) && !force) {
    await setAppDbWalMode();
    if (sampleDbPathForConnection) {
      await upsertE2eConnection(sampleDbPathForConnection);
    }
    return;
  }

  try {
    unlinkSync(appDbPath);
    unlinkSync(`${appDbPath}-wal`);
    unlinkSync(`${appDbPath}-shm`);
  } catch {
    // ignore
  }

  const appClient = createClient({ url: `file:${appDbPath}` });
  // Scenario steps write seed rows while the app server reads and writes the same
  // file. In rollback-journal mode a read transaction left open by the server
  // blocks those writes; WAL keeps readers and writers from blocking each other.
  await appClient.execute("PRAGMA journal_mode=WAL");
  const migrationFiles = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of migrationFiles) {
    const sql = readFileSync(path.join(migrationsDir, file), "utf8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const statement of statements) {
      await appClient.execute(statement);
    }
  }
  appClient.close();

  if (sampleDbPathForConnection) {
    await upsertE2eConnection(sampleDbPathForConnection);
  }
}

async function setAppDbWalMode() {
  const appClient = createClient({ url: `file:${appDbPath}` });
  await appClient.execute("PRAGMA journal_mode=WAL");
  appClient.close();
}

async function upsertE2eConnection(samplePath) {
  const appClient = createClient({ url: `file:${appDbPath}` });
  const now = Math.floor(Date.now() / 1000);

  const connections = [
    { id: "e2e-sqlite-id", name: "e2e-sqlite", url: `file:${samplePath}`, dialect: "sqlite" },
    // Shares the same underlying file, marked read-only via the `dadabase_readonly` query
    // param so the read-only mutation guard can be exercised end-to-end.
    {
      id: "e2e-sqlite-readonly-id",
      name: "e2e-sqlite-readonly",
      url: `file:${samplePath}?dadabase_readonly=1`,
      dialect: "sqlite",
    },
    // Saved queries are per connection: this pristine twin keeps the empty-state
    // scenario independent from favorites other features save on `e2e-sqlite`.
    {
      id: "e2e-sqlite-no-favorites-id",
      name: "e2e-sqlite-no-favorites",
      url: `file:${sampleNoFavoritesDbPath}`,
      dialect: "sqlite",
    },
    // CSV files as a database — directory mode over an in-memory DuckDB engine.
    {
      id: "e2e-csv-id",
      name: "e2e-csv",
      url: `file:${csvDir}`,
      dialect: "csv",
    },
    // Closed port — asserts unreachable DBs fail fast with a useful message (not a hang /
    // generic FiberFailure).
    {
      id: "e2e-unreachable-pg-id",
      name: "e2e-unreachable-pg",
      url: "postgres://dadabase:dadabase@127.0.0.1:1/dadabase",
      dialect: "postgres",
    },
  ];

  for (const conn of connections) {
    await appClient.execute({
      sql: `DELETE FROM database_connections WHERE name = ?`,
      args: [conn.name],
    });
    await appClient.execute({
      sql: `INSERT INTO database_connections (id, dialect, url, name, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [conn.id, conn.dialect, conn.url, conn.name, now, now],
    });
  }
  appClient.close();
}

async function prepareSampleDb(targetPath) {
  mkdirSync(tmpDir, { recursive: true });
  const sampleClient = createClient({ url: `file:${targetPath}` });

  // The app server and the Playwright worker share this file. In rollback-journal
  // mode a read transaction left open by the app blocks the worker's reset writes
  // for as long as it lives; WAL lets readers and the writer coexist.
  await sampleClient.execute("PRAGMA journal_mode=WAL");

  await sampleClient.execute("DROP TABLE IF EXISTS posts");
  await sampleClient.execute("DROP TABLE IF EXISTS favorites");
  await sampleClient.execute("DROP TABLE IF EXISTS memberships");
  await sampleClient.execute("DROP TABLE IF EXISTS notes");
  await sampleClient.execute("DROP TABLE IF EXISTS users");
  await sampleClient.execute("DROP TABLE IF EXISTS no_pk_items");
  // schema-mutate scenarios leave this behind when they fail mid-run
  await sampleClient.execute("DROP TABLE IF EXISTS widgets");

  await sampleClient.execute(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      age INTEGER,
      active INTEGER NOT NULL DEFAULT 1
    )
  `);
  await sampleClient.execute(`
    INSERT INTO users (name, email, age, active) VALUES
      ('Alice', 'alice@example.com', 30, 1),
      ('Bob', 'bob@example.com', 25, 1),
      ('Charlie', 'charlie@example.com', 35, 0)
  `);

  await sampleClient.execute(`
    CREATE TABLE posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      body TEXT
    )
  `);
  await sampleClient.execute(`
    INSERT INTO posts (user_id, title, body) VALUES
      (1, 'Hello', 'First post'),
      (2, 'World', 'Second post')
  `);

  await sampleClient.execute(`
    CREATE TABLE favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL
    )
  `);
  await sampleClient.execute(`
    INSERT INTO favorites (user_id, label) VALUES
      (3, 'star')
  `);

  await sampleClient.execute(`
    CREATE TABLE memberships (
      org_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL,
      PRIMARY KEY (org_id, user_id)
    )
  `);
  await sampleClient.execute(`
    INSERT INTO memberships (org_id, user_id, role) VALUES
      (1, 1, 'admin'),
      (1, 2, 'member')
  `);

  await sampleClient.execute(`
    CREATE TABLE notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      payload TEXT NOT NULL
    )
  `);
  await sampleClient.execute(`
    INSERT INTO notes (title, payload) VALUES
      ('meta', '{"color":"blue","count":1}')
  `);

  await sampleClient.execute(`
    CREATE TABLE no_pk_items (
      label TEXT NOT NULL,
      value TEXT
    )
  `);
  await sampleClient.execute(`
    INSERT INTO no_pk_items (label, value) VALUES
      ('alpha', '1'),
      ('beta', '2')
  `);

  sampleClient.close();
}

async function prepareSampleDbs() {
  await prepareSampleDb(sampleDbPath);
  // Untouched twin for scenarios that must start from pristine state: connection
  // URLs are unique, so it needs its own file. Build it from the same statements:
  // copying the file right after a write can miss rows still in its -wal file.
  await prepareSampleDb(sampleNoFavoritesDbPath);
}

function prepareCsvFixture() {
  // §B.6: 10 rows, mixed types incl. NULLs.
  mkdirSync(csvDir, { recursive: true });
  const rows = [];
  for (let i = 1; i <= 10; i++) {
    const active = i === 4 ? "" : i % 2 === 0 ? "true" : "false";
    rows.push([i, `person_${i}`, active, (i * 1.5).toFixed(1)].join(","));
  }
  writeFileSync(peopleCsvPath, `id,name,active,score\n${rows.join("\n")}\n`);
}

function writePaths() {
  writeFileSync(
    pathsFile,
    JSON.stringify(
      {
        sampleDbPath,
        appDbPath,
        appDbUrl: `file:${appDbPath}`,
        csvDir,
        peopleCsvPath,
      },
      null,
      2,
    ),
  );
}

/**
 * @param {{ forceAppDb?: boolean }} [options]
 */
export async function prepareE2eFixtures(options = {}) {
  await prepareSampleDbs();
  prepareCsvFixture();
  await ensureAppDb({
    force: options.forceAppDb ?? false,
    sampleDbPathForConnection: sampleDbPath,
  });
  writePaths();
  console.log(`[e2e] prepared fixtures in ${tmpDir}`);
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  await prepareE2eFixtures({ forceAppDb: true });
}
