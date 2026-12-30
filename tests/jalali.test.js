'use strict';

/**
 * Calendar regression tests. The server and browser both convert dates with the
 * Persian calendar; these checks cover known Nowruz boundaries, Esfand length, and
 * a full round trip so the conversion cannot drift again.
 *
 * Run with: npm test
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const server = require('../server/utils/jalali');
// The React client uses the ESM copy in lib/jalali.js. Load it here by stripping the
// export keywords, so the same conversion code is checked in both places.
const fs = require('node:fs');
const path = require('node:path');
const clientSource = fs.readFileSync(path.join(__dirname, '..', 'lib', 'jalali.js'), 'utf8').replace(/^export /gm, '');
const browser = new Function(`${clientSource}\nreturn { toJalali, fromJalali };`)();

for (const [name, lib] of [['server', server], ['browser', browser]]) {
  test(`${name}: known dates`, () => {
    assert.deepEqual(lib.toJalali(2026, 8, 23), { year: 1405, month: 6, day: 1 });
    assert.deepEqual(lib.toJalali(2026, 3, 21), { year: 1405, month: 1, day: 1 });
    assert.deepEqual(lib.toJalali(2026, 3, 20), { year: 1404, month: 12, day: 29 });
    assert.deepEqual(lib.fromJalali(1405, 6, 1), { year: 2026, month: 8, day: 23 });
  });

  test(`${name}: round trip 1990-2060`, () => {
    for (let t = Date.UTC(1990, 0, 1); t < Date.UTC(2060, 0, 1); t += 86400000) {
      const g = new Date(t);
      const j = lib.toJalali(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate());
      const back = lib.fromJalali(j.year, j.month, j.day);
      assert.deepEqual(back, { year: g.getUTCFullYear(), month: g.getUTCMonth() + 1, day: g.getUTCDate() });
    }
  });
}

test('server: Esfand length follows the 365/366-day year', () => {
  assert.equal(server.daysInJalaliMonth(1404, 12), 29);
  assert.equal(server.daysInJalaliMonth(1403, 12), 30);
});
