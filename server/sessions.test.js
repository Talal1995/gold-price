import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSessionStore } from './sessions.js';

test('sessions survive a restart and logout revokes only the selected token', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-session-test-'));
  const file = path.join(dir, 'sessions.json');
  try {
    const store = createSessionStore(file);
    const [first, second] = await Promise.all([store.create('a'), store.create('a')]);
    assert.notEqual(first, second);
    assert.equal((await fs.readFile(file, 'utf8')).includes(first), false);

    const restarted = createSessionStore(file);
    assert.equal((await restarted.get(first)).email, 'a');
    await restarted.revoke(first);
    const afterLogout = createSessionStore(file);
    assert.equal(await afterLogout.get(first), null);
    assert.equal((await afterLogout.get(second)).email, 'a');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('session write failures are reported without blocking later attempts', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'market-session-test-'));
  const parent = path.join(dir, 'data');
  try {
    await fs.writeFile(parent, 'not a directory');
    const store = createSessionStore(path.join(parent, 'sessions.json'));
    await assert.rejects(store.create('a'));
    await fs.unlink(parent);
    const token = await store.create('a');
    assert.equal((await store.get(token)).email, 'a');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
