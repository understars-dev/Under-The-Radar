import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';
import { onRequestGet } from '../functions/api/games.js';

// A fresh SQLite database for every request. Execute the real SQL used by both
// Cloudflare handlers, with the same prepare/bind/first/all interface as D1.
const rows = [
  [1, 'Zero', '2025-01-01', 'Action', 0, 0],
  [2, 'Tiny gem', '2025-01-01', 'RPG', 95, 10],
  [3, 'Growing gem', '2025-06-01', 'RPG', 90, 3001],
  [4, 'Boundary gem', '2025-06-01', 'Strategy', 100, 10000],
  [5, 'Popular gem', '2025-06-01', 'RPG', 99, 10001],
  [6, 'Large gem', '2025-06-01', 'RPG', 100, 20000],
  [7, 'Unknown rating', '2025-06-01', 'RPG', null, 42],
  [8, 'No review count', '2025-06-01', 'RPG', 95, null],
  [9, 'Early game', '2024-01-01', 'RPG', 70, 5],
  [10, 'Unreleased gem', null, 'RPG', 92, 12],
  [11, 'Perfect gem', '2025-01-01', 'RPG', 100, 1],
  [12, 'Perfect boundary', '2025-01-01', 'RPG', 100, 100],
  [13, 'Above boundary', '2025-01-01', 'RPG', 100, 101],
];
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE games (app_id INTEGER, name TEXT, release_date TEXT, genres TEXT, positive_percent REAL, total_reviews INTEGER)');
  const insert = db.prepare('INSERT INTO games VALUES (?,?,?,?,?,?)');
  for (const row of rows) insert.run(...row);
  return { db, env: { DB: { prepare(sql) {
    const statement = db.prepare(sql);
    return { bind(...args) { return {
      async first() { return statement.get(...args); },
      async all() { return { results: statement.all(...args) }; },
    }; } };
  } } } };
}
const handlers = {
  Worker: (request, env) => worker.fetch(request, env),
  Pages: (request, env) => onRequestGet({ request, env }),
};

for (const [name, handler] of Object.entries(handlers)) {
  async function search(query, expected) {
    const { db, env } = fixture();
    try {
      const response = await handler(new Request(`https://test.invalid/api/games${query ? '?' + query : ''}`), env);
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.total, expected.length);
      assert.equal(data.source, 'database');
      assert.deepEqual(data.games.map(game => game.id), expected);
    } finally { db.close(); }
  }
  test(`${name}: omitted filters use 0–100 reviews and exactly 100% positive`, async () => {
    await search('', [11, 12]);
    await search('q=gem', [11]);
  });
  test(`${name}: blank, whitespace and invalid values use defaults`, async () => {
    await search('min=&max=%20&positive=invalid&positiveMax=Infinity', [11, 12]);
    await search('max=undefined&positiveMax=', [11, 12]);
  });
  test(`${name}: explicit zero is a valid bound`, async () => {
    await search('max=0', []);
    await search('max=0&positive=0', [1]);
    await search('positiveMax=0', [1]);
    await search('min=0&max=0&positive=0&positiveMax=0', [1]);
  });
  test(`${name}: fallback and explicit max bounds cannot be below min`, async () => {
    await search('min=20000', [6]);
    await search('min=20000&max=invalid', [6]);
    await search('min=20000&max=10', [6]);
    await search('positive=95&positiveMax=0', [2]);
    await search('positiveMax=95', [2]);
  });
  test(`${name}: valid explicit filters and clamping still work`, async () => {
    await search('min=-10&max=100000001&positive=-5&positiveMax=150', [11, 12, 13, 4, 6, 5, 2, 10, 3, 9, 1]);
    await search('q=GEM&genre=rpg&min=10&max=4000&positive=90&positiveMax=95&releaseFrom=2025-01-01&releaseTo=2025-06-01', [2, 10, 3]);
    // Favorites search explicitly requests a much larger bound than discovery.
    await search('q=gem&min=0&max=100000000&positive=0&positiveMax=100&releaseFrom=&releaseTo=', [11, 4, 6, 5, 2, 10, 3]);
  });
}
