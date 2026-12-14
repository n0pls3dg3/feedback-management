import { readFile } from 'node:fs/promises';
let cached;
export async function readTrainingSource() {
  if (!cached) cached = readFile(new URL('../src/data/onlineReviews.json', import.meta.url), 'utf8').then(JSON.parse).catch((error) => { cached = null; throw error; });
  return cached;
}
