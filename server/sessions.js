import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'sessions.json');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export function createSessionStore(file = process.env.SESSIONS_FILE || defaultFile) {
  let cache;
  let writes = Promise.resolve();

  async function load() {
    if (cache) return cache;
    try {
      const data = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid session store');
      }
      cache = data;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      cache = {};
    }
    return cache;
  }

  function update(change) {
    const operation = writes.then(async () => {
      const next = { ...await load() };
      const result = change(next);
      await fs.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(next), { mode: 0o600 });
      await fs.rename(tmp, file);
      cache = next;
      return result;
    });
    writes = operation.catch(() => {});
    return operation;
  }

  return {
    async create(email) {
      const token = randomBytes(32).toString('base64url');
      await update((data) => { data[hashToken(token)] = { email, createdAt: Date.now() }; });
      return token;
    },
    async get(token) {
      await writes;
      return (await load())[hashToken(token)] ?? null;
    },
    async revoke(token) {
      await update((data) => { delete data[hashToken(token)]; });
    },
  };
}
