import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openStore(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, 'matches.sqlite'));
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS match_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      snapshot TEXT NOT NULL
    );`);
  const read = db.prepare('SELECT snapshot FROM match_state WHERE id = 1');
  const save = db.prepare(`INSERT INTO match_state(id, snapshot) VALUES (1, ?)
    ON CONFLICT(id) DO UPDATE SET snapshot = excluded.snapshot`);
  return {
    get() {
      const row = read.get();
      return row ? JSON.parse(row.snapshot) : { matches: [], lastSync: null };
    },
    save(snapshot) {
      save.run(JSON.stringify(snapshot));
    },
    close() {
      db.close();
    },
  };
}
