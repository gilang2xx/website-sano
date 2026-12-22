// Menangkap UTM/click-id dari URL saat orang mendarat dari iklan (Google
// Search, PMax, dst), simpan di sessionStorage supaya bertahan sepanjang
// kunjungan, lalu tempelkan sebagai tag ke pesan WhatsApp.
//
// KENAPA INI PERLU. Iklan yang lompat LANGSUNG ke WhatsApp (mis. Meta
// Click-to-WhatsApp lewat link pelacakan CRM) sudah bisa dilacak dari
// sisi CRM. Tapi Google Search & PMax mengarah ke WEBSITE ini dulu --
// begitu orang pindah dari sini ke WhatsApp, jejak "dari iklan/campaign
// mana" hilang total kecuali WEBSITE INI yang menempelkannya sendiri ke
// pesan WA. Tanpa ini, PMax/Search/organik semuanya kelihatan sama di CRM.
//
// Situs ini SPA dengan BrowserRouter (index.tsx) -- UTM tetap dibaca dari
// window.location.search seperti biasa (mis. sanomatrassehat.com/kontak?utm_source=google).

const STORAGE_KEY = "sano_ref";

interface RefInfo {
  source?: string;
  medium?: string;
  campaign?: string;
  capturedAt?: string;
  /** Kode kunjungan terlihat (mis. "G7K2P"), hanya diisi bila flag VITE_KODE_KUNJUNGAN=on. */
  kode?: string;
}

// Alias penulisan sumber Google Ads di Final URL suffix (mis. "google-ads",
// "google_ads", "Google Ads", "googleads"). Parser CRM membaca tag
// "<source>-<medium>-<campaign>" dengan split("-"), jadi "google-ads-cpc"
// terbaca source "google" + medium "ads" (bukan medium berbayar) dan salah
// masuk WEBSITE_ORGANIC. Alias dinormalkan ke sumber kanonis "google" sebelum
// disimpan. Hanya alias Google Ads yang terbukti bermasalah; sumber lain
// TIDAK diutak-atik.
function isGoogleAdsAlias(rawSource: string): boolean {
  return rawSource.toLowerCase().replace(/[\s_-]+/g, "") === "googleads";
}

/**
 * Terjemahkan query URL jadi referral iklan, atau null kalau tidak ada
 * penanda iklan sama sekali. Fungsi murni (tidak menyentuh storage) supaya
 * bisa diuji terpisah.
 *
 * ATURAN PRIORITAS -- UTM eksplisit tidak pernah ditimpa diam-diam:
 *   - source/medium/campaign dari UTM eksplisit SELALU menang.
 *   - click-id iklan (gclid/gbraid/wbraid = Google, fbclid = Meta) hanya
 *     MENGISI yang kosong: source default (google/meta) dan medium "cpc".
 *     Nilai mentah click-id tidak pernah dibaca keluar dari fungsi ini --
 *     hanya "ada/tidak ada". Tidak disimpan, tidak dikirim ke mana pun.
 *   - Kalau click-id Google dan fbclid sama-sama ada tanpa utm_source,
 *     Google didahulukan (perilaku lama).
 */
export function resolveAdReferral(params: URLSearchParams): RefInfo | null {
  const rawSource = (params.get("utm_source") || "").trim();
  const medium = params.get("utm_medium");
  const campaign = params.get("utm_campaign");
  // Google Ads auto-tagging: gclid (web), gbraid (iOS app -> web), wbraid
  // (web -> app). Ketiganya sama-sama menandai klik iklan Google berbayar.
  const googleClick = !!(params.get("gclid") || params.get("gbraid") || params.get("wbraid"));
  const metaClick = !!params.get("fbclid"); // Meta auto-tagging

  // Tidak ada penanda iklan APAPUN di URL ini -- JANGAN timpa referral
  // yang sudah tersimpan dari halaman sebelumnya. Orang bisa klik-klik ke
  // beberapa halaman situs sebelum akhirnya klik tombol WA; referral
  // aslinya (halaman pertama yang didarati dari iklan) harus tetap hidup.
  if (!rawSource && !medium && !campaign && !googleClick && !metaClick) return null;

  const aliasGoogleAds = rawSource !== "" && isGoogleAdsAlias(rawSource);
  const source = aliasGoogleAds ? "google" : rawSource || undefined;

  // Click-id SAMA-SAMA penanda iklan berbayar -- kalau salah satu ada,
  // medium default-nya HARUS "cpc" juga, kalau tidak backend
  // (leadSourceFromRefTag) yang medium-aware membacanya sebagai bukan-iklan.
  // Alias Google Ads tanpa utm_medium juga diberi "cpc": nama sumbernya
  // sendiri sudah menyatakan "Ads". Medium eksplisit (termasuk "cpm" atau
  // "organic") tidak pernah diubah.
  const berbayar = googleClick || metaClick || aliasGoogleAds;
  return {
    source: source || (googleClick ? "google" : metaClick ? "meta" : undefined),
    medium: medium || (berbayar ? "cpc" : undefined),
    campaign: campaign || undefined,
    capturedAt: new Date().toISOString(),
  };
}

// Asal kunjungan tanpa penanda iklan. Hanya kanal yang memang dilaporkan; sumber
// lain tidak diberi tag karangan dan tetap terbaca "kanal tidak diketahui" di CRM.
const KANAL_REFERRER: Array<{ cocok: RegExp; source: string; medium: string }> = [
  { cocok: /(^|\.)linktr\.ee$/, source: "linktree", medium: "referral" },
  { cocok: /(^|\.)tiktok\.com$|^com\.zhiliaoapp\.musically$|^com\.ss\.android\.ugc\.trill$/, source: "tiktok", medium: "social" },
  { cocok: /(^|\.)instagram\.com$|^com\.instagram\.android$/, source: "ig", medium: "social" },
  { cocok: /(^|\.)facebook\.com$|^com\.facebook\.katana$/, source: "facebook", medium: "social" },
  { cocok: /(^|\.)google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, source: "google", medium: "organic" },
];

/**
 * Terjemahkan document.referrer jadi asal kunjungan, atau null kalau tidak
 * dikenali. Hanya nama kanalnya yang dipakai; URL lengkap tidak disimpan.
 */
export function resolveReferrerChannel(referrer: string): RefInfo | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    const kanal = KANAL_REFERRER.find((k) => k.cocok.test(host));
    if (!kanal) return null;
    return { source: kanal.source, medium: kanal.medium, capturedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}

// ─── Parameter iklan lengkap (UTM + jenis click-id), untuk event click_whatsapp ──
//
// Terpisah dari "sano_ref" (yang dipakai tag pesan WA + CRM, formatnya TIDAK
// diubah). Disimpan per sesi; hanya ditimpa bila URL baru membawa parameter iklan.
// Nilai MENTAH gclid/gbraid/wbraid/fbclid TIDAK disimpan di sini maupun di
// resolveAdReferral: hanya jenisnya (`click_id_type`). Kode klik Google Ads
// disimpan terpisah, lihat "Kode klik Google Ads" di bawah.
const PARAMS_KEY = "sano_ads";
export type AdParams = Partial<Record<"utm_source" | "utm_medium" | "utm_campaign" | "utm_content" | "utm_term" | "click_id_type", string>>;
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

/** Murni (bisa diuji): ambil UTM + jenis click-id dari query. Kosong = {}. */
export function parseAdParams(params: URLSearchParams): AdParams {
  const out: AdParams = {};
  for (const k of UTM_KEYS) {
    const v = (params.get(k) || "").trim().slice(0, 100);
    if (v) out[k] = v;
  }
  const id = (["gclid", "gbraid", "wbraid", "fbclid"] as const).find((k) => params.get(k));
  if (id) out.click_id_type = id;
  return out;
}

export function captureAdParams(): void {
  if (typeof window === "undefined") return;
  const baru = parseAdParams(new URLSearchParams(window.location.search));
  if (Object.keys(baru).length === 0) return;
  try { sessionStorage.setItem(PARAMS_KEY, JSON.stringify(baru)); } catch { /* gagal diam-diam */ }
}

export function getAdParams(): AdParams {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(PARAMS_KEY);
    return raw ? (JSON.parse(raw) as AdParams) : {};
  } catch {
    return {};
  }
}

// ─── Kode klik Google Ads (gclid/gbraid/wbraid), untuk impor konversi offline ──
//
// Disimpan di localStorage 90 hari (masa atribusi Google Ads) supaya pengunjung yang kembali
// tanpa iklan tetap terhubung ke klik aslinya. Dikirim ke CRM hanya bersama kode kunjungan
// saat tombol WhatsApp diklik (kirimKodeKlikGoogle); tanpa data pribadi.
const KODE_KLIK_KEY = "sano_gclid";
const KODE_KLIK_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const KODE_KLIK_VALID = /^[A-Za-z0-9_-]{10,200}$/;
const JENIS_KODE_KLIK = ["gclid", "gbraid", "wbraid"] as const;
export type KodeKlikGoogle = Partial<Record<(typeof JENIS_KODE_KLIK)[number], string>>;

/** Murni (bisa diuji): kode klik Google dari query; yang bentuknya tidak sah dibuang. */
export function parseKodeKlikGoogle(params: URLSearchParams): KodeKlikGoogle {
  const out: KodeKlikGoogle = {};
  for (const k of JENIS_KODE_KLIK) {
    const v = (params.get(k) || "").trim();
    if (KODE_KLIK_VALID.test(v)) out[k] = v;
  }
  return out;
}

/** Murni (bisa diuji): isi localStorage -> kode klik yang masih berlaku; kosong bila rusak, tanpa cap waktu, atau lewat 90 hari. */
export function bacaKodeKlikGoogle(raw: string | null, sekarang: number): KodeKlikGoogle {
  if (!raw) return {};
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (typeof d.t !== "number" || sekarang - d.t > KODE_KLIK_TTL_MS) return {};
    const out: KodeKlikGoogle = {};
    for (const k of JENIS_KODE_KLIK) {
      const v = d[k];
      if (typeof v === "string" && KODE_KLIK_VALID.test(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function adaKodeKlikTersimpan(): boolean {
  try {
    return Object.keys(bacaKodeKlikGoogle(localStorage.getItem(KODE_KLIK_KEY), Date.now())).length > 0;
  } catch {
    return false;
  }
}

/** Klik iklan baru (URL membawa kode klik) menggantikan yang lama; URL tanpa kode klik tidak menghapus apa pun. */
function simpanKodeKlikGoogle(): void {
  const klik = parseKodeKlikGoogle(new URLSearchParams(window.location.search));
  if (Object.keys(klik).length === 0) return;
  try { localStorage.setItem(KODE_KLIK_KEY, JSON.stringify({ ...klik, t: Date.now() })); } catch { /* gagal diam-diam */ }
}

/**
 * Panggil SEKALI per navigasi di root app (Layout.tsx, yang mount sekali
 * dan tidak pernah unmount selama SPA ini hidup).
 */
export function captureAdReferral(): void {
  if (typeof window === "undefined") return;
  captureAdParams();
  simpanKodeKlikGoogle();
  const iklan = resolveAdReferral(new URLSearchParams(window.location.search));

  try {
    // Referrer hanya mengisi yang kosong: tidak pernah menimpa referral iklan.
    const tersimpan = sessionStorage.getItem(STORAGE_KEY);
    const info = iklan || (tersimpan ? null : resolveReferrerChannel(document.referrer));
    if (!info) return;
    if (isKodeKunjunganAktif()) {
      // Satu kode per sumber: reload/navigasi dengan UTM yang SAMA tidak
      // mengganti kode; sumber/kampanye baru = kode baru.
      const lama: RefInfo | null = tersimpan ? JSON.parse(tersimpan) : null;
      const sama = !!lama && lama.source === info.source && lama.medium === info.medium && lama.campaign === info.campaign;
      info.kode = sama && lama?.kode && KODE_VALID.test(lama.kode) ? lama.kode : buatKode(hurufKanal(info));
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(info));
  } catch {
    // sessionStorage bisa gagal (mode privat browser lama, dsb) -- gagal
    // diam-diam, dampaknya cuma "pesan WA tidak bertag", bukan error user.
  }
}

// ─── Hydration (prerender/SSG) ──────────────────────────────────────────
//
// Halaman kini dirender dulu di server saat build (tanpa sessionStorage),
// jadi href WhatsApp di HTML statis SELALU tanpa tag. Render pertama di
// client (hydration) harus menghasilkan href yang SAMA persis, kalau tidak
// React memberi peringatan mismatch dan TIDAK memperbaiki atribut href itu
// (referral iklan bisa hilang diam-diam). Maka selama hydration
// getStoredRef() sengaja mengembalikan null; begitu hydration selesai,
// endAttributionHydration() menempelkan tag ke semua link wa.me yang sudah
// ada di DOM. Render sesudahnya (navigasi SPA) memakai buildWaHref biasa.
let hydrationPending = false;

/** Panggil SEBELUM hydrateRoot(). */
export function beginAttributionHydration(): void {
  hydrationPending = true;
}

/**
 * Panggil SEKALI setelah hydration selesai (Layout mount) dan SETELAH
 * captureAdReferral() untuk kunjungan ini. Menempelkan tag referral ke
 * link wa.me yang dirender tanpa tag; no-op kalau tidak ada referral.
 */
export function endAttributionHydration(): void {
  if (!hydrationPending) return;
  hydrationPending = false;
  if (typeof document === "undefined" || (!getRefTag() && !getVisitCode())) return;

  document.querySelectorAll<HTMLAnchorElement>('a[href^="https://wa.me/"]').forEach((a) => {
    try {
      const url = new URL(a.href);
      const text = url.searchParams.get("text");
      if (text === null || text.includes(GAYA_STANDAR.start) || text.includes(GAYA_APPLE.start) || text.includes(KODE_PREFIX)) return;
      a.href = buildWaHref(text, url.pathname.replace(/^\//, ""));
    } catch {
      // href tak bisa di-parse -- biarkan apa adanya.
    }
  });
}

function getStoredRef(): RefInfo | null {
  if (typeof window === "undefined" || hydrationPending) return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Tag ringkas, contoh "google-cpc-brand" atau "google-pmax". Return null
 * kalau tidak ada referral tersimpan -- kunjungan organik/direct TIDAK
 * diberi tag karangan.
 */
export function getRefTag(): string | null {
  const ref = getStoredRef();
  if (!ref) return null;
  const bagian = [ref.source || "unknown", ref.medium, ref.campaign].filter(Boolean);
  return bagian
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

// ─── Tag TAK TERLIHAT (zero-width Unicode) ──────────────────────────────
//
// Awalnya tag ditulis kasat mata "(ref: google-cpc)" -- customer sempat
// lihat itu di kotak chat WA sebelum kirim. Sekarang dienkode pakai
// karakter Unicode "zero-width" (lebar render = NOL, tidak pernah
// terlihat di layar/font/tema manapun) supaya pesan yang dilihat customer
// bersih 100%, tapi datanya tetap ikut terkirim dalam teks & bisa dibaca
// ulang oleh CRM.
//
// ⚠️ IMPLEMENTASI INI HARUS SELALU DISAMAKAN MANUAL dengan versi decode-nya
// di backend/src/services/leadAttribution.js (repo CRM terpisah, tidak ada
// package bersama) -- kalau salah satu diubah, yang lain ikut diubah.
//
// ⚠️ RAPUH BY DESIGN (sudah didiskusikan & diterima): kalau customer
// menghapus SEMUA teks prefilled lalu mengetik ulang dari nol, tag ini
// ikut hilang tanpa jejak -- tidak ada encoding yang bisa selamat dari
// itu, karena datanya nitip DI DALAM teks yang dihapus. Kalau customer
// cuma NAMBAH di belakang (paling umum -- WA taruh kursor di ujung),
// tag tetap aman: marker START/END dicari DI MANA SAJA dalam teks, tidak
// diwajibkan persis di ujung kalimat.
//
// SENGAJA pakai String.fromCharCode(kode hex), BUKAN karakter invisible
// ditempel langsung di source -- karakter literal gampang rusak/hilang
// kalau lewat editor, git, atau konversi encoding lain, dan mustahil
// diperiksa dengan mata (persis masalahnya: tidak kelihatan!).
// fromCharCode(0x200B) selalu utuh apa adanya, bisa dibaca siapa pun yang
// buka file ini, dan gampang dicocokkan manual dengan versi decode di
// backend/src/services/leadAttribution.js.
const REF_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789-";
const kar = (...kode: number[]) => kode.map((k) => String.fromCharCode(k)).join("");

// Dua "gaya" karakter, susunan payload sama (6 bit per simbol). HARUS SAMA dengan GAYA di CRM.
//  - standar (Android/desktop): zero-width 200B/200C, penanda 200D x2 .. 2060 x2.
//  - apple (iPhone/iPad/Mac): WhatsApp iOS membuang zero-width, tetapi LRM/RLM (200E/200F) dan
//    variation selector FE00/FE01 lolos (uji iPhone asli, 9 Des 2026, 8 kandidat).
//    Bit 0/1 = LRM/RLM, penanda mulai = FE00 x2, selesai = FE01 x2.
type GayaTag = { bit0: string; bit1: string; start: string; end: string };
const GAYA_STANDAR: GayaTag = { bit0: kar(0x200b), bit1: kar(0x200c), start: kar(0x200d, 0x200d), end: kar(0x2060, 0x2060) };
const GAYA_APPLE: GayaTag = { bit0: kar(0x200e), bit1: kar(0x200f), start: kar(0xfe00, 0xfe00), end: kar(0xfe01, 0xfe01) };

// Simbol ke-63 (111111) di luar REF_ALPHABET = pemisah tag | kode kunjungan. Disamakan dengan
// decodePayload di CRM (leadAttribution.js). Payload tanpa pemisah = format lama.
const SIMBOL_PEMISAH = 63;

function simbolKeBit(idx: number, g: GayaTag): string {
  let out = "";
  for (const bit of idx.toString(2).padStart(6, "0")) out += bit === "1" ? g.bit1 : g.bit0;
  return out;
}

function encodeInvisibleTag(tag: string, kode: string | undefined, g: GayaTag): string {
  let payload = "";
  for (const ch of tag) {
    const idx = REF_ALPHABET.indexOf(ch);
    if (idx === -1) continue; // karakter di luar alfabet -- lewati, jangan gagal total
    payload += simbolKeBit(idx, g);
  }
  if (kode) {
    payload += simbolKeBit(SIMBOL_PEMISAH, g);
    for (const ch of kode.toLowerCase()) {
      const idx = REF_ALPHABET.indexOf(ch);
      if (idx !== -1) payload += simbolKeBit(idx, g);
    }
  }
  return g.start + payload + g.end;
}

function bacaUA(): string {
  return typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
}

/**
 * Kode terlihat "(Kode: ...)" hanya bila UA tak terbaca (tidak bisa memilih gaya tag, jadi tetap
 * ada cadangan terlihat). Perangkat yang dikenal membawa kode di dalam tag tak terlihat.
 */
function pakaiKodeTerlihat(): boolean {
  return !bacaUA();
}

/** Apple (iPhone/iPad/Mac; iPadOS Safari mengaku Macintosh) memakai gaya yang lolos WhatsApp iOS. */
function gayaTag(): GayaTag {
  return /iPhone|iPad|iPod|Macintosh/i.test(bacaUA()) ? GAYA_APPLE : GAYA_STANDAR;
}

/**
 * Bangun URL wa.me lengkap dari pesan dasar yang SUDAH ADA di tiap
 * halaman (jangan diseragamkan -- pesan spesifik per halaman itu berguna
 * buat sales tahu konteksnya). Kalau tidak ada referral tersimpan, pesan
 * dikembalikan APA ADANYA -- tidak ada tag tersembunyi yang menempel.
 */
export function buildWaHref(baseMessage: string, phone: string = "6285187283900"): string {
  // Kode dulu: getVisitCode() bisa menyimpan referral yang belum tertangkap, supaya getRefTag() ikut terisi.
  const kode = getVisitCode();
  const tag = getRefTag();
  const terlihat = !!kode && pakaiKodeTerlihat();
  // Pengunjung kembali tanpa sumber baru tapi dengan gclid tersimpan: kode W-nya ikut dikirim ke CRM bersama gclid,
  // jadi harus ada di pesan juga (tag tanpa nama kampanye, hanya kode), kalau tidak CRM tak bisa mengikat gclid ke chat.
  const hanyaKode = !tag && !!kode && !terlihat && adaKodeKlikTersimpan();
  let pesan = tag
    ? `${baseMessage}${encodeInvisibleTag(tag, terlihat ? undefined : kode ?? undefined, gayaTag())}`
    : hanyaKode ? `${baseMessage}${encodeInvisibleTag("", kode ?? undefined, gayaTag())}` : baseMessage;
  if (terlihat && !baseMessage.includes(KODE_PREFIX)) pesan += ` ${KODE_PREFIX}${kode})`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(pesan)}`;
}

// ─── Kode kunjungan TERLIHAT, mis. "(Kode: G7K2P)" ──────────────────────
//
// KENAPA (16 Nov 2026). Uji production: tag tak terlihat di atas sampai ke
// CRM dari HP non-iPhone (2/2), tetapi TIDAK dari iPhone (0/2), sehingga
// lead iPhone dari iklan tercatat "kanal tidak diketahui". Kode pendek yang
// terlihat ini adalah cadangan yang tahan iPhone: huruf pertama = kanal,
// empat sisanya acak (pembeda kunjungan). Tag tak terlihat TETAP dipasang
// karena membawa nama kampanye (Android).
//
// Tampil di SEMUA tombol WA (termasuk pengunjung tanpa sumber = "W"),
// hanya bila flag build VITE_KODE_KUNJUNGAN=on. Flag mati = pesan persis
// seperti sebelumnya (rollback tanpa revert).
//
// ⚠️ HARUS SELARAS dengan parser di CRM (backend/src/services/
// leadAttribution.js: KODE_KUNJUNGAN_PATTERN & KANAL_KODE): huruf kanal,
// alfabet, dan bentuk "(Kode: XXXXX)".
//
//   G Google Ads        M Meta Ads (fb/ig/meta berbayar)   T TikTok Ads
//   I Instagram organik S Google organik                   L Linktree
//   R sumber lain       W tanpa sumber (langsung)
export const KODE_PREFIX = "(Kode: ";
const KODE_ALFABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // tanpa 0/O/1/I/L
const KODE_VALID = /^[GMTISLRW][ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
const KODE_KEY_TANPA_SUMBER = "sano_kode";
// Sama dengan MEDIUM_BERBAYAR di CRM (leadSourceFromRefTag).
const MEDIUM_BERBAYAR = new Set(["cpc", "ppc", "paid", "display", "pmax"]);
let kodeCadangan: string | null = null; // dipakai bila sessionStorage tidak bisa ditulis

export function isKodeKunjunganAktif(): boolean {
  return import.meta.env.VITE_KODE_KUNJUNGAN === "on";
}

/** Huruf kanal dari referral tersimpan; null/undefined = "W" (tanpa sumber). */
export function hurufKanal(ref: RefInfo | null | undefined): string {
  if (!ref) return "W";
  const source = String(ref.source || "").toLowerCase();
  const medium = String(ref.medium || "").toLowerCase();
  const berbayar = MEDIUM_BERBAYAR.has(medium);
  // "video" = iklan YouTube; berbayar hanya untuk google (sama dengan CRM).
  if (source === "google") return berbayar || medium === "video" ? "G" : "S";
  if (source === "meta" || source === "facebook" || source === "fb") return berbayar ? "M" : "R";
  if (source === "ig" || source === "instagram") return berbayar ? "M" : "I";
  if (source === "tiktok") return berbayar ? "T" : "R";
  if (source === "linktree") return "L";
  return "R";
}

function buatKode(huruf: string): string {
  const n = KODE_ALFABET.length;
  let acak = "";
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (c && typeof c.getRandomValues === "function") {
    const b = new Uint8Array(4);
    c.getRandomValues(b);
    for (const x of b) acak += KODE_ALFABET[x % n];
  } else {
    for (let i = 0; i < 4; i++) acak += KODE_ALFABET[Math.floor(Math.random() * n)];
  }
  return huruf + acak;
}

// ─── Iklan landing page -> SANSS (bukan lewat pesan WA) ─────────────────
//
// Saat klik WA dari sesi iklan Meta yang utm_content-nya ID iklan (angka),
// kirim satu beacon { kode, adId, campaign, lp } supaya CRM bisa memetakan
// "(Kode: M....)" di chat ke iklan Meta-nya. Sesi iklan Google video (YouTube,
// utm_medium=video) mengirim { kode, kreatif, campaign, lp }: kreatif = nama
// kreatif dari utm_content, untuk "(Kode: G....)". Kode = getVisitCode() yang
// sama dengan yang ditempel buildWaHref. Tanpa data pribadi. Gagal = diam.
// Format harus selaras dengan rapikanKlikLp di CRM (services/lpAdTouch.js).
const LP_KLIK_URL = "https://app.sanomatrassehat.com/api/lp/klik";

/** utm_content -> nama kreatif: huruf kecil a-z, 0-9, tanda hubung; maks 60. Kosong bila tak ada yang tersisa. */
function rapikanKreatif(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
}

export function kirimKlikIklanLp(): void {
  if (typeof window === "undefined" || !isKodeKunjunganAktif()) return;
  try {
    const ads = getAdParams();
    const source = String(getStoredRef()?.source || "").toLowerCase();
    let muatan: { adId: string } | { kreatif: string };
    if (source === "google") {
      const kreatif = rapikanKreatif(ads.utm_content || "");
      if ((ads.utm_medium || "").toLowerCase() !== "video" || !kreatif) return;
      muatan = { kreatif };
    } else {
      const adId = ads.utm_content || "";
      if (!/^\d{5,25}$/.test(adId)) return;
      const meta = ["meta", "facebook", "fb"].includes(source)
        || (ads.utm_source || "").toLowerCase() === "meta"
        || ads.click_id_type === "fbclid";
      if (!meta) return;
      muatan = { adId };
    }
    const kode = getVisitCode();
    if (!kode) return;
    const body = JSON.stringify({
      kode,
      ...muatan,
      campaign: (ads.utm_campaign || "").slice(0, 120),
      lp: window.location.pathname.replace(/\/+$/, "") || "/",
    });
    // Bukan sendBeacon: JSON lintas-origin memicu preflight OPTIONS, dan POST-nya hilang
    // saat halaman langsung pindah ke WhatsApp. fetch keepalive tetap jalan setelah pindah.
    fetch(LP_KLIK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true, credentials: "omit" }).catch(() => {});
  } catch {
    // gagal diam-diam: tidak boleh mengganggu klik WA
  }
}

const kodeKlikTerkirim = new Set<string>();
/** Kirim kode klik Google Ads yang tersimpan beserta kode kunjungan, supaya CRM bisa mengikatnya ke customer begitu chat pertama masuk. */
export function kirimKodeKlikGoogle(): void {
  if (typeof window === "undefined" || !isKodeKunjunganAktif()) return;
  try {
    const klik = bacaKodeKlikGoogle(localStorage.getItem(KODE_KLIK_KEY), Date.now());
    if (Object.keys(klik).length === 0) return;
    const kode = getVisitCode();
    if (!kode) return;
    const kunci = kode + JSON.stringify(klik);
    if (kodeKlikTerkirim.has(kunci)) return;
    kodeKlikTerkirim.add(kunci);
    // Path dirapikan ke bentuk yang diterima CRM (huruf, angka, _ - /; maks 79) supaya artikel berslug panjang tidak membuang kode klik.
    const lp = (window.location.pathname.replace(/\/+$/, "") || "/").replace(/[^A-Za-z0-9_\-/]/g, "-").slice(0, 79);
    const body = JSON.stringify({ kode, ...klik, campaign: (getAdParams().utm_campaign || "").slice(0, 120), lp });
    fetch(LP_KLIK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true, credentials: "omit" }).catch(() => {});
  } catch {
    // gagal diam-diam: tidak boleh mengganggu klik WA
  }
}

/**
 * Kode kunjungan untuk pesan WA, atau null bila flag mati / selama
 * hydration (HTML statis harus identik dengan render pertama).
 */
export function getVisitCode(): string | null {
  if (!isKodeKunjunganAktif() || typeof window === "undefined" || hydrationPending) return null;
  try {
    let raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Link WA bisa dirender (komponen lazy) sebelum effect captureAdReferral jalan.
      // Tangkap dulu supaya kode ikut sumber (G/M...), bukan W yang beda dari beacon.
      captureAdReferral();
      raw = sessionStorage.getItem(STORAGE_KEY);
    }
    if (raw) {
      const ref: RefInfo = JSON.parse(raw);
      if (ref.kode && KODE_VALID.test(ref.kode)) return ref.kode;
      // Referral tersimpan sebelum fitur ini aktif: lengkapi sekali.
      ref.kode = buatKode(hurufKanal(ref));
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(ref));
      return ref.kode;
    }
    const w = sessionStorage.getItem(KODE_KEY_TANPA_SUMBER);
    if (w && KODE_VALID.test(w)) return w;
    const baru = buatKode("W");
    sessionStorage.setItem(KODE_KEY_TANPA_SUMBER, baru);
    return baru;
  } catch {
    // Storage tidak bisa dipakai: kode tetap konsisten selama halaman hidup.
    if (!kodeCadangan) kodeCadangan = buatKode(hurufKanal(null));
    return kodeCadangan;
  }
}
