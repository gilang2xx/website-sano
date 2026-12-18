// Cek kode klik Google Ads (gclid/gbraid/wbraid): parsing URL dan masa berlaku 90 hari. Jalankan: node scripts/verify-click-ids.mjs
import assert from "node:assert/strict";
import { parseKodeKlikGoogle, bacaKodeKlikGoogle } from "../utils/attribution.ts";

const GCLID = "Cj0KCQiA_example-Gclid_123";
const HARI = 24 * 60 * 60 * 1000;
const q = (s) => new URLSearchParams(s);
const sekarang = Date.UTC(2026, 11, 20);

assert.deepEqual(parseKodeKlikGoogle(q(`gclid=${GCLID}&utm_source=google`)), { gclid: GCLID });
assert.deepEqual(parseKodeKlikGoogle(q("gbraid=0AAAAAD-abc_123456")), { gbraid: "0AAAAAD-abc_123456" });
assert.deepEqual(parseKodeKlikGoogle(q("fbclid=abcdefghijklmnop")), {}, "fbclid bukan kode klik Google");
for (const buruk of ["pendek", "a".repeat(201), "ada spasi", "<script>", "x';DROP"]) {
  assert.deepEqual(parseKodeKlikGoogle(q(`gclid=${encodeURIComponent(buruk)}`)), {}, buruk);
}

const simpan = (t, isi = { gclid: GCLID }) => JSON.stringify({ ...isi, t });
assert.deepEqual(bacaKodeKlikGoogle(simpan(sekarang - 89 * HARI), sekarang), { gclid: GCLID }, "89 hari masih berlaku");
assert.deepEqual(bacaKodeKlikGoogle(simpan(sekarang - 91 * HARI), sekarang), {}, "91 hari kedaluwarsa");
assert.deepEqual(bacaKodeKlikGoogle(JSON.stringify({ gclid: GCLID }), sekarang), {}, "tanpa cap waktu ditolak");
assert.deepEqual(bacaKodeKlikGoogle(simpan(sekarang, { gclid: "rusak!" }), sekarang), {}, "isi tidak sah dibuang");
for (const raw of [null, "", "bukan json", "[]", "null"]) assert.deepEqual(bacaKodeKlikGoogle(raw, sekarang), {}, String(raw));

console.log("verify-click-ids: OK");
