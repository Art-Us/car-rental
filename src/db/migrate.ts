import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

async function runMigrations() {
  const connectionString =
    process.env.DATABASE_URL ||
    "postgresql://wypozyczalnia:wypozyczalnia_haslo@localhost:5432/wypozyczalnia";

  const pool = new Pool({ connectionString });

  try {
    const migrationsDir = path.resolve(process.cwd(), "src/db/migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    await pool.query(`
      CREATE TABLE IF NOT EXISTS _schema_migrations (
        filename VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of files) {
      const existing = await pool.query(
        "SELECT 1 FROM _schema_migrations WHERE filename = $1",
        [file],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        console.log(`[db:migrate] Pominieto (juz zastosowana): ${file}`);
        continue;
      }

      const sqlContent = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(sqlContent);
        await client.query("INSERT INTO _schema_migrations (filename) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`[db:migrate] Zastosowano migracje: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }

    console.log("[db:migrate] Wszystkie migracje zakonczone pomyslnie.");
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error("[db:migrate] Blad migracji:", err);
  process.exit(1);
});
