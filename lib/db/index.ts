import "server-only"

import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "@/lib/db/schema"

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to connect to Neon.")
}

const globalForDatabase = globalThis as typeof globalThis & {
  postgresPool?: Pool
}

const pool =
  globalForDatabase.postgresPool ??
  new Pool({ connectionString: databaseUrl, max: 10 })

if (process.env.NODE_ENV !== "production") {
  globalForDatabase.postgresPool = pool
}

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message)
})

export const db = drizzle(pool, { schema })
export { pool }
