import { neon } from '@neondatabase/serverless';

export const EMPTY_STORES = { operations: { feedbacks: [], cases: {} }, training: { imported: [], annotations: {} } };
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS mvp_store (resource text PRIMARY KEY CHECK (resource IN ('operations', 'training')), data jsonb NOT NULL, version integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS mvp_rate_limits (key text PRIMARY KEY, hits integer NOT NULL, window_start timestamptz NOT NULL)`,
];
export function createRepository(query) {
  return {
    async setup() {
      for (const statement of SCHEMA) await query(statement, []);
      for (const [resource, data] of Object.entries(EMPTY_STORES)) await query('INSERT INTO mvp_store (resource, data) VALUES ($1, $2::jsonb) ON CONFLICT (resource) DO NOTHING', [resource, JSON.stringify(data)]);
    },
    async read(resource) {
      const rows = await query('SELECT data, version, updated_at FROM mvp_store WHERE resource = $1', [resource]);
      if (!rows.length) throw Error('schema_not_initialized');
      return { data: rows[0].data, version: rows[0].version, updatedAt: rows[0].updated_at };
    },
    async write(resource, version, data) {
      const rows = await query('UPDATE mvp_store SET data = $1::jsonb, version = version + 1, updated_at = now() WHERE resource = $2 AND version = $3 RETURNING data, version, updated_at', [JSON.stringify(data), resource, version]);
      return rows.length ? { data: rows[0].data, version: rows[0].version, updatedAt: rows[0].updated_at } : null;
    },
    async limit(key, maximum, seconds, now = new Date()) {
      const rows = await query(`INSERT INTO mvp_rate_limits (key, hits, window_start) VALUES ($1, 1, $2::timestamptz)
        ON CONFLICT (key) DO UPDATE SET hits = CASE WHEN mvp_rate_limits.window_start <= $2::timestamptz - $3 * interval '1 second' THEN 1 ELSE mvp_rate_limits.hits + 1 END,
        window_start = CASE WHEN mvp_rate_limits.window_start <= $2::timestamptz - $3 * interval '1 second' THEN $2::timestamptz ELSE mvp_rate_limits.window_start END RETURNING hits`, [key, now.toISOString(), seconds]);
      return rows[0].hits <= maximum;
    },
  };
}
let cachedUrl, cachedRepository;
export function database(env = process.env) {
  if (!env.DATABASE_URL) throw Error('database_not_configured');
  if (cachedUrl !== env.DATABASE_URL) {
    const sql = neon(env.DATABASE_URL);
    cachedRepository = createRepository((text, values) => sql.query(text, values));
    cachedUrl = env.DATABASE_URL;
  }
  return cachedRepository;
}
