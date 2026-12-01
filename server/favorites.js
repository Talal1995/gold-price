import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.FAVORITES_FILE || path.join(__dirname, 'data', 'favorites.json');

export const MAX_FAVORITES = 100;
const TYPES = new Set(['metal', 'stock', 'index', 'etf', 'crypto']);

let cache = null;
let writeChain = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Failed to read favorites file:', err.message);
    cache = {};
  }
  return cache;
}

// Writes are serialized and atomic (temp file + rename) so concurrent saves
// can't interleave or leave a half-written file behind.
function persist(data) {
  writeChain = writeChain.then(async () => {
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, FILE);
  });
  return writeChain;
}

// Returns a cleaned, de-duplicated list, or null if the payload is invalid.
export function sanitizeFavorites(items) {
  if (!Array.isArray(items) || items.length > MAX_FAVORITES) return null;
  const seen = new Set();
  const clean = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const { id, type, label, symbolLabel } = item;
    if (![id, label, symbolLabel].every((v) => typeof v === 'string' && v.length > 0 && v.length <= 120)) {
      return null;
    }
    if (!TYPES.has(type)) return null;
    const key = `${type}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({ id, type, label, symbolLabel });
  }
  return clean;
}

export async function getFavorites(email) {
  const data = await load();
  return data[email] || [];
}

export async function setFavorites(email, items) {
  const data = await load();
  data[email] = items;
  await persist(data);
  return items;
}
