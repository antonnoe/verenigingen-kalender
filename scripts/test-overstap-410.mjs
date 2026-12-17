// Overstap van Nederlanders.fr naar nlfr-v2: de NING-feed geeft daarna HTTP 410. Dat mag geen waarschuwing geven, een andere
// fout wel. Geen netwerk, geen schrijfactie. Draaien (na npm install in scripts/): node --test scripts/test-overstap-410.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const K = createRequire(import.meta.url)('./update-events.js');
const RSS = '<rss><channel><item><title>Borrel</title><link>https://x.test/1</link><pubDate>' + new Date().toUTCString() + '</pubDate></item></channel></rss>';
const ATOM = '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Bericht</title></entry></feed>';

async function ronde(antwoordNlfr) {
  const echteFetch = globalThis.fetch, echtSchrijven = fs.writeFileSync, echtLog = console.log;
  let nieuws = null;
  globalThis.fetch = async (u) => String(u).includes('nederlanders.fr') ? antwoordNlfr() : new Response(RSS, { status: 200 });
  fs.writeFileSync = (pad, inhoud) => { assert.match(pad, /nieuws\.json$/); nieuws = JSON.parse(inhoud); };
  console.log = () => {};
  const warnings = [];
  try { await K.verzamelNieuws(warnings); } finally { globalThis.fetch = echteFetch; fs.writeFileSync = echtSchrijven; console.log = echtLog; }
  return { bron: nieuws.bronnen.find((b) => b.id === 'nederlanders-fr'), melding: warnings.find((w) => w.bron_id === 'nieuws-nederlanders-fr'), nieuws };
}

test('voor de overstap: de feed antwoordt, bron ok, geen waarschuwing', async () => {
  const r = await ronde(() => new Response(ATOM, { status: 200 }));
  assert.equal(r.bron.status, 'ok');
  assert.equal(r.melding, undefined);
});

test('na de overstap: 410 is vervallen, geen waarschuwing, de andere bronnen lopen door', async () => {
  const r = await ronde(() => new Response('Deze feed bestaat niet meer.', { status: 410 }));
  assert.equal(r.bron.status, 'vervallen');
  assert.equal(r.melding, undefined);
  assert.ok(r.nieuws.items.some((i) => i.bron_id === 'nlvp'));
});

test('een andere fout blijft een storing met waarschuwing', async () => {
  const r = await ronde(() => new Response('weg', { status: 404 }));
  assert.equal(r.bron.status, 'down');
  assert.ok(r.melding);
});

test('410 bij een gewone vereniging blijft een storing', () => {
  const fout = { httpStatus: 410 };
  assert.equal(K.isVervallenFeed(K.NIEUWS_BRONNEN.nlvp, fout), false);
  assert.equal(K.isVervallenFeed(K.NIEUWS_BRONNEN['nederlanders-fr'], fout), true);
});
