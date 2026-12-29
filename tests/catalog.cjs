// Validate all bundled previews, names, and server-side color fingerprints.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
global.window = global;
require('../js/seed-luts.js');
require('../js/z30-presets.js');
require('../js/catalog.js');
const api = readFileSync(__dirname + '/../functions/api/luts.js','utf8');
const items = window.Z5_SEED_LUTS;
assert.equal(items.length,44);
assert.equal(new Set(items.map(x => x.zh)).size,44);
assert.equal(new Set(items.map(x => x.id)).size,44);
const digests = Object.values(global.NikonCatalog);
assert.equal(new Set(digests).size,digests.length);
const tables = [];
const categories = {};
for (const x of items) {
  const bytes = Buffer.from(x.tableB64,'base64');
  assert.equal(bytes.length,17**3*6);
  const grid = new Uint16Array(Uint8Array.from(bytes).buffer);
  if (x.pack === 'z30') {
    assert.ok(api.includes(createHash('sha256').update(x.tableB64).digest('hex')));
    assert.match(global.NikonCatalog[x.id],/^[0-9a-f]{64}$/);
    for (const ref of tables) {
      const mean = grid.reduce((s,v,i)=>s+Math.abs(v-ref[i]),0)/grid.length;
      assert.ok(mean>154, x.zh);
    }
    categories[x.category]=(categories[x.category]||0)+1;
  }
  tables.push(grid);
}
assert.deepEqual(categories,{film:10,cinema:6,japan:4,portrait:5,landscape:5,mono:4});
console.log(categories);
