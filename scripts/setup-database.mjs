import { database } from '../server/database.mjs';
try { await database().setup(); console.log('Database schema ready. Existing records were preserved.'); }
catch { console.error('Database setup failed. Check DATABASE_URL and Neon connectivity. No credential is printed.'); process.exitCode = 1; }
