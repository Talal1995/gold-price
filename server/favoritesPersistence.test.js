import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('preserves data on read or write failure and allows later saves', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-favorites-test-'));
  const dataDir = path.join(dir, 'data');
  const file = path.join(dataDir, 'favorites.json');
  try {
    await fs.mkdir(dataDir);
    await fs.writeFile(file, '{invalid');
    process.env.FAVORITES_FILE = file;
    const { getFavorites, setFavorites } = await import('./favorites.js');
    await assert.rejects(getFavorites('a'), SyntaxError);
    await fs.writeFile(file, '{}');
    assert.deepEqual(await getFavorites('a'), []);

    await fs.rename(dataDir, path.join(dir, 'backup'));
    await fs.writeFile(dataDir, 'not a directory');
    await assert.rejects(setFavorites('a', [{ id: 'gold' }]));
    assert.deepEqual(await getFavorites('a'), []);
    await fs.unlink(dataDir);
    await fs.rename(path.join(dir, 'backup'), dataDir);

    await Promise.all([
      setFavorites('a', [{ id: 'gold' }]),
      setFavorites('b', [{ id: 'nvda' }]),
    ]);
    assert.deepEqual(await getFavorites('a'), [{ id: 'gold' }]);
    assert.deepEqual(await getFavorites('b'), [{ id: 'nvda' }]);
    const saved = JSON.parse(await fs.readFile(file, 'utf8'));
    assert.deepEqual(saved, { a: [{ id: 'gold' }], b: [{ id: 'nvda' }] });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
