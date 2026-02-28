import "dotenv/config";
import { ensureDatabaseSchema } from "../db/bootstrap";
import { pool } from "../db/client";

try {
  await ensureDatabaseSchema();
  console.log("Database bootstrap completed.");
} finally {
  await pool.end();
}
