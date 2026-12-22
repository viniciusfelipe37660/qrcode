import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { TEST_DATABASE } from "./database";

/** Sobe um Postgres descartável (sem Docker) e aplica as migrations do projeto. */
export default async function setup() {
  const dataDir = mkdtempSync(path.join(tmpdir(), "qrcode-test-"));
  const postgres = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: TEST_DATABASE.user,
    password: TEST_DATABASE.password,
    port: TEST_DATABASE.port,
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });

  await postgres.initialise();
  await postgres.start();
  await postgres.createDatabase(TEST_DATABASE.name);

  const client = postgres.getPgClient(TEST_DATABASE.name);
  await client.connect();
  const migrations = path.resolve("prisma/migrations");
  const folders = readdirSync(migrations, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const folder of folders) {
    await client.query(readFileSync(path.join(migrations, folder, "migration.sql"), "utf8"));
  }
  await client.end();

  return async () => {
    await postgres.stop();
    rmSync(dataDir, { recursive: true, force: true });
  };
}
