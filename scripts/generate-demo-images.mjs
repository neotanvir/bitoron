#!/usr/bin/env node
/**
 * Generates the static demo artwork under `public/`.
 *
 *   node scripts/generate-demo-images.mjs
 *
 * Everything it writes is self-contained SVG — no network access, no external
 * assets, no licensing constraints — so the demo renders identically on any
 * machine and offline.
 *
 * Product filenames follow the contract in `src/data/catalog/index.ts`
 * (`imagePathsFor`): `/products/<product-id>-<n>.svg`. To avoid the seed and
 * the generator drifting apart, the product list is parsed straight out of the
 * `src/data/catalog/products.*.ts` seed files rather than duplicated here.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SEED_DIR = join(ROOT, "src/data/catalog");
const PUBLIC_DIR = join(ROOT, "public");

const IMAGES_PER_PRODUCT = 4;

// --- Palette -----------------------------------------------------------------
// Mirrors the tone palette used by the UI (see docs/ui-guidelines.md).

const TONES = {
  orange: { light: "#ffedd5", mid: "#fb923c", dark: "#b34c0b", ink: "#7c3407" },
  rose: { light: "#ffe4e6", mid: "#fb7185", dark: "#9f1239", ink: "#881337" },
  sky: { light: "#e0f2fe", mid: "#38bdf8", dark: "#075985", ink: "#0c4a6e" },
  emerald: { light: "#d1fae5", mid: "#34d399", dark: "#065f46", ink: "#064e3b" },
  violet: { light: "#ede9fe", mid: "#a78bfa", dark: "#5b21b6", ink: "#4c1d95" },
  amber: { light: "#fef3c7", mid: "#fbbf24", dark: "#92400e", ink: "#78350f" },
};

/** Stable per-id hash so same-tone products still differ slightly. */
function hash(text) {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) >>> 0;
  }
  return value;
}

// --- Shapes ------------------------------------------------------------------
// Each art key maps to a drawing function returning SVG markup centred on a
// 200×200 viewBox. Several related art keys intentionally share a primitive.

const shapes = {
  watch: (c) => `
    <rect x="76" y="42" width="48" height="26" rx="8" fill="${c.dark}" opacity=".55"/>
    <rect x="76" y="132" width="48" height="26" rx="8" fill="${c.dark}" opacity=".55"/>
    <rect x="62" y="60" width="76" height="80" rx="20" fill="${c.dark}"/>
    <rect x="72" y="70" width="56" height="60" rx="14" fill="${c.light}" opacity=".92"/>
    <circle cx="100" cy="100" r="16" fill="none" stroke="${c.mid}" stroke-width="4"/>
    <path d="M100 92v9l6 4" stroke="${c.dark}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  earbuds: (c) => `
    <path d="M70 66c14 0 22 10 22 24s-6 30-18 30-18-14-18-28 4-26 14-26z" fill="${c.dark}"/>
    <circle cx="72" cy="80" r="9" fill="${c.light}" opacity=".9"/>
    <path d="M130 66c14 0 22 10 22 24s-6 30-18 30-18-14-18-28 4-26 14-26z" fill="${c.dark}" opacity=".82"/>
    <circle cx="132" cy="80" r="9" fill="${c.light}" opacity=".9"/>
    <rect x="76" y="128" width="48" height="30" rx="12" fill="${c.mid}" opacity=".75"/>`,
  speaker: (c) => `
    <rect x="58" y="52" width="84" height="96" rx="18" fill="${c.dark}"/>
    <circle cx="100" cy="88" r="22" fill="${c.light}" opacity=".9"/>
    <circle cx="100" cy="88" r="10" fill="${c.mid}"/>
    <circle cx="100" cy="126" r="12" fill="${c.light}" opacity=".55"/>
    <rect x="72" y="42" width="56" height="8" rx="4" fill="${c.mid}" opacity=".7"/>`,
  phone: (c) => `
    <rect x="66" y="38" width="68" height="124" rx="14" fill="${c.dark}"/>
    <rect x="74" y="50" width="52" height="94" rx="7" fill="${c.light}" opacity=".92"/>
    <rect x="90" y="150" width="20" height="5" rx="2.5" fill="${c.light}" opacity=".7"/>
    <circle cx="100" cy="45" r="2.5" fill="${c.light}" opacity=".8"/>`,
  laptop: (c) => `
    <rect x="52" y="56" width="96" height="64" rx="8" fill="${c.dark}"/>
    <rect x="60" y="64" width="80" height="48" rx="4" fill="${c.light}" opacity=".92"/>
    <path d="M40 128h120l10 16H30z" fill="${c.mid}"/>
    <rect x="86" y="132" width="28" height="4" rx="2" fill="${c.dark}" opacity=".4"/>`,
  camera: (c) => `
    <rect x="46" y="66" width="108" height="76" rx="14" fill="${c.dark}"/>
    <rect x="84" y="54" width="32" height="16" rx="6" fill="${c.dark}"/>
    <circle cx="100" cy="104" r="26" fill="${c.light}" opacity=".9"/>
    <circle cx="100" cy="104" r="15" fill="${c.mid}"/>
    <circle cx="100" cy="104" r="6" fill="${c.ink}" opacity=".7"/>
    <circle cx="134" cy="80" r="4" fill="${c.light}" opacity=".8"/>`,
  lamp: (c) => `
    <path d="M100 40l34 52H66z" fill="${c.dark}"/>
    <rect x="94" y="92" width="12" height="52" rx="4" fill="${c.mid}"/>
    <ellipse cx="100" cy="152" rx="34" ry="10" fill="${c.dark}" opacity=".8"/>
    <circle cx="100" cy="80" r="9" fill="${c.light}" opacity=".85"/>`,
  fan: (c) => `
    <circle cx="100" cy="94" r="42" fill="none" stroke="${c.dark}" stroke-width="7"/>
    <path d="M100 94c0-20 8-30 20-30s10 22-20 30z" fill="${c.mid}"/>
    <path d="M100 94c18 8 26 18 20 30s-24 2-20-30z" fill="${c.mid}" opacity=".85"/>
    <path d="M100 94c-18-8-30-6-32 8s18 18 32-8z" fill="${c.mid}" opacity=".7"/>
    <circle cx="100" cy="94" r="8" fill="${c.dark}"/>
    <rect x="94" y="136" width="12" height="22" rx="4" fill="${c.dark}"/>`,
  bottle: (c) => `
    <rect x="88" y="34" width="24" height="20" rx="5" fill="${c.dark}"/>
    <path d="M82 54h36c6 14 10 22 10 40v52a14 14 0 0 1-14 14H86a14 14 0 0 1-14-14V94c0-18 4-26 10-40z" fill="${c.dark}"/>
    <rect x="82" y="100" width="36" height="34" rx="6" fill="${c.light}" opacity=".85"/>`,
  serum: (c) => `
    <rect x="92" y="30" width="16" height="26" rx="4" fill="${c.ink}" opacity=".75"/>
    <rect x="78" y="56" width="44" height="16" rx="6" fill="${c.dark}"/>
    <rect x="74" y="72" width="52" height="84" rx="14" fill="${c.dark}"/>
    <rect x="82" y="88" width="36" height="52" rx="8" fill="${c.light}" opacity=".85"/>
    <circle cx="100" cy="114" r="10" fill="${c.mid}" opacity=".8"/>`,
  lipstick: (c) => `
    <path d="M84 58l32-22v34H84z" fill="${c.mid}"/>
    <rect x="84" y="70" width="32" height="20" rx="4" fill="${c.light}" opacity=".8"/>
    <rect x="80" y="90" width="40" height="72" rx="8" fill="${c.dark}"/>
    <rect x="80" y="112" width="40" height="8" fill="${c.mid}" opacity=".6"/>`,
  cream: (c) => `
    <ellipse cx="100" cy="70" rx="44" ry="12" fill="${c.mid}"/>
    <path d="M56 70v54a44 12 0 0 0 88 0V70z" fill="${c.dark}"/>
    <ellipse cx="100" cy="70" rx="30" ry="8" fill="${c.light}" opacity=".8"/>
    <rect x="70" y="96" width="60" height="20" rx="6" fill="${c.light}" opacity=".35"/>`,
  perfume: (c) => `
    <rect x="92" y="26" width="16" height="18" rx="3" fill="${c.ink}" opacity=".8"/>
    <rect x="84" y="44" width="32" height="14" rx="4" fill="${c.mid}"/>
    <rect x="68" y="58" width="64" height="100" rx="12" fill="${c.dark}"/>
    <rect x="80" y="76" width="40" height="60" rx="8" fill="${c.light}" opacity=".8"/>
    <circle cx="100" cy="106" r="14" fill="${c.mid}" opacity=".7"/>`,
  brush: (c) => `
    <path d="M92 34h16l4 34H88z" fill="${c.mid}"/>
    <rect x="86" y="68" width="28" height="18" rx="5" fill="${c.ink}" opacity=".7"/>
    <rect x="90" y="86" width="20" height="76" rx="8" fill="${c.dark}"/>
    <path d="M60 96l14 60M140 96l-14 60" stroke="${c.dark}" stroke-width="7" stroke-linecap="round" opacity=".5"/>`,
  bag: (c) => `
    <path d="M62 76h76l10 84H52z" fill="${c.dark}"/>
    <path d="M80 76V60a20 20 0 0 1 40 0v16" fill="none" stroke="${c.mid}" stroke-width="8"/>
    <rect x="86" y="104" width="28" height="20" rx="6" fill="${c.light}" opacity=".8"/>`,
  wallet: (c) => `
    <rect x="48" y="66" width="104" height="70" rx="12" fill="${c.dark}"/>
    <rect x="48" y="88" width="104" height="10" fill="${c.mid}" opacity=".6"/>
    <rect x="112" y="94" width="34" height="22" rx="7" fill="${c.light}" opacity=".85"/>
    <circle cx="129" cy="105" r="5" fill="${c.mid}"/>`,
  shoe: (c) => `
    <path d="M40 128c14-4 22-12 30-24s16-22 26-22c12 0 14 12 22 18s26 8 38 14c8 4 8 18-4 20H46c-8 0-10-4-6-6z" fill="${c.dark}"/>
    <path d="M40 138h116c2 8-2 12-10 12H48c-8 0-10-6-8-12z" fill="${c.ink}" opacity=".6"/>
    <path d="M92 92c8 6 16 12 26 16" stroke="${c.light}" stroke-width="5" opacity=".7" fill="none" stroke-linecap="round"/>`,
  shirt: (c) => `
    <path d="M74 48l26 12 26-12 32 20-14 26-14-6v76H70V88l-14 6-14-26z" fill="${c.dark}"/>
    <path d="M86 48c4 12 24 12 28 0" fill="none" stroke="${c.light}" stroke-width="5" opacity=".8"/>`,
  sunglasses: (c) => `
    <rect x="34" y="82" width="56" height="38" rx="16" fill="${c.dark}"/>
    <rect x="110" y="82" width="56" height="38" rx="16" fill="${c.dark}"/>
    <path d="M90 92h20" stroke="${c.mid}" stroke-width="7"/>
    <rect x="42" y="90" width="40" height="22" rx="10" fill="${c.light}" opacity=".45"/>`,
  "watch-strap": (c) => `
    <rect x="80" y="34" width="40" height="34" rx="8" fill="${c.mid}" opacity=".6"/>
    <rect x="80" y="132" width="40" height="34" rx="8" fill="${c.mid}" opacity=".6"/>
    <rect x="64" y="64" width="72" height="72" rx="16" fill="${c.dark}"/>
    <circle cx="100" cy="100" r="24" fill="${c.light}" opacity=".9"/>
    <path d="M100 84v16l10 6" stroke="${c.dark}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  cookware: (c) => `
    <ellipse cx="100" cy="104" rx="52" ry="18" fill="${c.dark}"/>
    <path d="M48 104v18a52 18 0 0 0 104 0v-18z" fill="${c.dark}"/>
    <ellipse cx="100" cy="104" rx="38" ry="12" fill="${c.light}" opacity=".7"/>
    <rect x="146" y="92" width="34" height="9" rx="4.5" fill="${c.ink}" opacity=".7"/>`,
  blender: (c) => `
    <path d="M74 44h52l-6 76H80z" fill="${c.light}" opacity=".85" stroke="${c.dark}" stroke-width="4"/>
    <rect x="74" y="120" width="52" height="40" rx="10" fill="${c.dark}"/>
    <circle cx="100" cy="140" r="9" fill="${c.mid}"/>
    <path d="M84 92h32" stroke="${c.mid}" stroke-width="5" stroke-linecap="round"/>`,
  kettle: (c) => `
    <path d="M62 78h68v56a20 20 0 0 1-20 20H82a20 20 0 0 1-20-20z" fill="${c.dark}"/>
    <rect x="80" y="60" width="32" height="18" rx="6" fill="${c.mid}"/>
    <path d="M130 92c18 4 18 30 0 34" fill="none" stroke="${c.dark}" stroke-width="8"/>
    <rect x="74" y="104" width="30" height="26" rx="6" fill="${c.light}" opacity=".7"/>`,
  knife: (c) => `
    <path d="M62 44c30 10 52 34 58 62l-14 6c-8-26-26-46-50-56z" fill="${c.dark}"/>
    <rect x="104" y="108" width="46" height="16" rx="8" transform="rotate(24 104 108)" fill="${c.ink}" opacity=".8"/>
    <path d="M70 56c22 10 38 26 44 46" stroke="${c.light}" stroke-width="4" fill="none" opacity=".6"/>`,
  mug: (c) => `
    <rect x="58" y="62" width="72" height="82" rx="14" fill="${c.dark}"/>
    <path d="M130 84c22 0 22 38 0 38" fill="none" stroke="${c.dark}" stroke-width="10"/>
    <rect x="70" y="78" width="48" height="26" rx="8" fill="${c.light}" opacity=".8"/>`,
  storage: (c) => `
    <rect x="50" y="70" width="100" height="76" rx="10" fill="${c.dark}"/>
    <rect x="50" y="58" width="100" height="16" rx="7" fill="${c.mid}"/>
    <rect x="66" y="92" width="68" height="14" rx="5" fill="${c.light}" opacity=".7"/>
    <rect x="66" y="114" width="42" height="12" rx="5" fill="${c.light}" opacity=".45"/>`,
  pills: (c) => `
    <rect x="66" y="56" width="68" height="94" rx="14" fill="${c.dark}"/>
    <rect x="78" y="42" width="44" height="18" rx="6" fill="${c.mid}"/>
    <rect x="78" y="80" width="44" height="34" rx="8" fill="${c.light}" opacity=".85"/>
    <path d="M100 88v18M91 97h18" stroke="${c.mid}" stroke-width="6" stroke-linecap="round"/>`,
  monitor: (c) => `
    <rect x="48" y="56" width="104" height="72" rx="12" fill="${c.dark}"/>
    <rect x="58" y="66" width="84" height="52" rx="6" fill="${c.light}" opacity=".9"/>
    <path d="M68 96l12-12 10 16 12-24 10 20h20" fill="none" stroke="${c.mid}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="86" y="130" width="28" height="22" rx="5" fill="${c.dark}" opacity=".7"/>`,
  mask: (c) => `
    <path d="M52 78c30-12 66-12 96 0v30c0 26-24 42-48 42S52 134 52 108z" fill="${c.dark}"/>
    <path d="M52 92h96M52 108h96" stroke="${c.light}" stroke-width="4" opacity=".45"/>
    <path d="M52 82C36 86 32 96 36 106M148 82c16 4 20 14 16 24" fill="none" stroke="${c.mid}" stroke-width="6"/>`,
  dumbbell: (c) => `
    <rect x="80" y="90" width="40" height="16" rx="4" fill="${c.mid}"/>
    <rect x="52" y="70" width="26" height="56" rx="9" fill="${c.dark}"/>
    <rect x="122" y="70" width="26" height="56" rx="9" fill="${c.dark}"/>
    <rect x="36" y="82" width="18" height="32" rx="7" fill="${c.ink}" opacity=".75"/>
    <rect x="146" y="82" width="18" height="32" rx="7" fill="${c.ink}" opacity=".75"/>`,
  yoga: (c) => `
    <rect x="42" y="74" width="116" height="52" rx="14" fill="${c.dark}"/>
    <ellipse cx="46" cy="100" rx="14" ry="26" fill="${c.mid}"/>
    <path d="M74 88h64M74 112h48" stroke="${c.light}" stroke-width="5" opacity=".55" stroke-linecap="round"/>`,
  ball: (c) => `
    <circle cx="100" cy="100" r="52" fill="${c.dark}"/>
    <path d="M100 62l18 14-7 22h-22l-7-22z" fill="${c.light}" opacity=".9"/>
    <path d="M62 92l16 12-6 20M138 92l-16 12 6 20M82 142h36" stroke="${c.light}" stroke-width="5" fill="none" opacity=".6" stroke-linecap="round"/>`,
  bicycle: (c) => `
    <circle cx="62" cy="122" r="26" fill="none" stroke="${c.dark}" stroke-width="8"/>
    <circle cx="140" cy="122" r="26" fill="none" stroke="${c.dark}" stroke-width="8"/>
    <path d="M62 122l26-46h34l18 46M88 76h30" fill="none" stroke="${c.mid}" stroke-width="7" stroke-linecap="round"/>
    <path d="M96 122h20" stroke="${c.dark}" stroke-width="6" stroke-linecap="round"/>`,
  stroller: (c) => `
    <path d="M56 76h56c14 0 24 12 24 26v18H56z" fill="${c.dark}"/>
    <path d="M56 120l-14 26" stroke="${c.dark}" stroke-width="8" stroke-linecap="round"/>
    <path d="M136 120l14 26" stroke="${c.dark}" stroke-width="8" stroke-linecap="round"/>
    <circle cx="66" cy="152" r="12" fill="${c.ink}" opacity=".8"/>
    <circle cx="140" cy="152" r="12" fill="${c.ink}" opacity=".8"/>
    <path d="M112 76c14-8 26-4 32 8" fill="none" stroke="${c.mid}" stroke-width="7" stroke-linecap="round"/>`,
  toy: (c) => `
    <rect x="46" y="104" width="44" height="44" rx="8" fill="${c.dark}"/>
    <rect x="96" y="104" width="44" height="44" rx="8" fill="${c.mid}"/>
    <rect x="72" y="56" width="44" height="44" rx="8" fill="${c.dark}" opacity=".85"/>
    <circle cx="94" cy="78" r="6" fill="${c.light}" opacity=".9"/>
    <circle cx="68" cy="126" r="6" fill="${c.light}" opacity=".7"/>`,
  "bottle-baby": (c) => `
    <path d="M88 28h24v14H88z" fill="${c.mid}"/>
    <path d="M82 42h36v16H82z" fill="${c.ink}" opacity=".6"/>
    <rect x="74" y="58" width="52" height="102" rx="18" fill="${c.dark}"/>
    <rect x="84" y="82" width="32" height="56" rx="8" fill="${c.light}" opacity=".85"/>
    <path d="M92 96h16M92 112h16" stroke="${c.mid}" stroke-width="4" stroke-linecap="round"/>`,
  book: (c) => `
    <path d="M44 56h50c6 0 12 4 12 10v88c0-6-6-10-12-10H44z" fill="${c.dark}"/>
    <path d="M156 56h-50c-6 0-12 4-12 10v88c0-6 6-10 12-10h50z" fill="${c.mid}"/>
    <path d="M58 78h32M58 96h32M114 78h32M114 96h24" stroke="${c.light}" stroke-width="4" opacity=".6" stroke-linecap="round"/>`,
  pen: (c) => `
    <path d="M124 34l24 18-72 96-30 12 8-32z" fill="${c.dark}"/>
    <path d="M124 34l24 18-12 16-24-18z" fill="${c.mid}"/>
    <path d="M46 160l8-32 14 10z" fill="${c.ink}" opacity=".8"/>`,
  notebook: (c) => `
    <rect x="52" y="42" width="96" height="118" rx="10" fill="${c.dark}"/>
    <rect x="52" y="42" width="18" height="118" fill="${c.ink}" opacity=".6"/>
    <path d="M84 74h44M84 94h44M84 114h30" stroke="${c.light}" stroke-width="5" opacity=".6" stroke-linecap="round"/>
    <circle cx="61" cy="66" r="4" fill="${c.light}" opacity=".7"/>
    <circle cx="61" cy="100" r="4" fill="${c.light}" opacity=".7"/>
    <circle cx="61" cy="134" r="4" fill="${c.light}" opacity=".7"/>`,
  "car-care": (c) => `
    <path d="M40 122l12-34c3-8 9-12 18-12h60c9 0 15 4 18 12l12 34z" fill="${c.dark}"/>
    <rect x="34" y="118" width="132" height="26" rx="10" fill="${c.mid}"/>
    <circle cx="66" cy="146" r="11" fill="${c.ink}" opacity=".8"/>
    <circle cx="134" cy="146" r="11" fill="${c.ink}" opacity=".8"/>
    <path d="M72 88h56l6 20H66z" fill="${c.light}" opacity=".75"/>`,
  tyre: (c) => `
    <circle cx="100" cy="100" r="54" fill="${c.dark}"/>
    <circle cx="100" cy="100" r="30" fill="${c.light}" opacity=".85"/>
    <circle cx="100" cy="100" r="12" fill="${c.mid}"/>
    <path d="M100 46v14M100 140v14M46 100h14M140 100h14M62 62l10 10M138 62l-10 10M62 138l10-10M138 138l-10-10" stroke="${c.light}" stroke-width="6" opacity=".5" stroke-linecap="round"/>`,
  tools: (c) => `
    <path d="M56 44l26 26-12 12-26-26c-6 10-4 24 6 32l40 40c8 10 22 12 32 6l-58-58c-8-10-8-24-8-32z" fill="${c.dark}"/>
    <rect x="104" y="104" width="52" height="16" rx="8" transform="rotate(45 104 104)" fill="${c.mid}"/>`,
};

/** Art keys that reuse another key's primitive. */
const ART_ALIASES = { "watch-strap": "watch-strap" };

function shapeFor(art) {
  const key = ART_ALIASES[art] ?? art;
  return shapes[key] ?? shapes.storage;
}

// --- Composition -------------------------------------------------------------

/**
 * Four views per product, each a different composition of the same silhouette
 * so a gallery reads as multiple photos of one item rather than one image
 * repeated.
 */
const VIEWS = [
  { id: 1, scale: 1, rotate: 0, offsetY: 0, angle: 135 },
  { id: 2, scale: 0.92, rotate: -12, offsetY: 4, angle: 200 },
  { id: 3, scale: 1.35, rotate: 6, offsetY: 10, angle: 60 },
  { id: 4, scale: 0.74, rotate: 0, offsetY: -6, angle: 315, boxed: true },
];

function productSvg(id, tone, art, view) {
  const c = TONES[tone] ?? TONES.orange;
  const seed = hash(id + view.id);
  const drift = (seed % 12) - 6;
  const gradientId = `g${(seed % 99999).toString(36)}`;

  const box = view.boxed
    ? `<rect x="40" y="40" width="120" height="120" rx="16" fill="none" stroke="${c.dark}" stroke-width="3" stroke-dasharray="8 7" opacity=".45"/>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img">
<defs><linearGradient id="${gradientId}" gradientTransform="rotate(${view.angle + drift})">
<stop offset="0%" stop-color="${c.light}"/><stop offset="100%" stop-color="${c.mid}" stop-opacity=".55"/>
</linearGradient></defs>
<rect width="200" height="200" rx="18" fill="url(#${gradientId})"/>
<circle cx="${58 + drift}" cy="${52 - drift}" r="46" fill="#fff" opacity=".22"/>
${box}
<g transform="translate(100 ${100 + view.offsetY}) rotate(${view.rotate}) scale(${view.scale}) translate(-100 -100)">
${shapeFor(art)(c).trim()}
</g>
</svg>`;
}

// --- Category & banner art ---------------------------------------------------

function categorySvg(slug, tone, art) {
  const c = TONES[tone] ?? TONES.orange;
  const gradientId = `c${(hash(slug) % 99999).toString(36)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img">
<defs><linearGradient id="${gradientId}" gradientTransform="rotate(140)">
<stop offset="0%" stop-color="${c.light}"/><stop offset="100%" stop-color="${c.mid}" stop-opacity=".6"/>
</linearGradient></defs>
<rect width="200" height="200" rx="100" fill="url(#${gradientId})"/>
<g transform="translate(100 100) scale(.82) translate(-100 -100)">${shapeFor(art)(c).trim()}</g>
</svg>`;
}

function bannerSvg({ id, tone, art, title, subtitle }) {
  const c = TONES[tone] ?? TONES.orange;
  const gradientId = `b${(hash(id) % 99999).toString(36)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 300" width="800" height="300" role="img">
<defs><linearGradient id="${gradientId}" gradientTransform="rotate(20)">
<stop offset="0%" stop-color="${c.dark}"/><stop offset="100%" stop-color="${c.mid}"/>
</linearGradient></defs>
<rect width="800" height="300" rx="24" fill="url(#${gradientId})"/>
<circle cx="690" cy="70" r="130" fill="#fff" opacity=".12"/>
<circle cx="620" cy="250" r="80" fill="#fff" opacity=".08"/>
<text x="56" y="126" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="44" font-weight="700" fill="#fff">${title}</text>
<text x="56" y="172" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="22" fill="#fff" opacity=".85">${subtitle}</text>
<rect x="56" y="200" width="180" height="46" rx="23" fill="#fff" opacity=".95"/>
<text x="146" y="230" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="18" font-weight="700" fill="${c.dark}">Shop Now</text>
<g transform="translate(660 150) scale(1.1) translate(-100 -100)" opacity=".9">${shapeFor(art)({ ...c, dark: "#ffffff", mid: "#ffffff", light: c.light, ink: "#ffffff" }).trim()}</g>
</svg>`;
}

// --- Seed parsing ------------------------------------------------------------

/**
 * Extracts `{ id, tone, art, imageCount }` from the seed files. Kept as text
 * parsing (rather than importing the TS) so the script has no build step; it
 * fails loudly if the seed shape changes.
 */
function parseSeeds() {
  const files = readdirSync(SEED_DIR).filter(
    (name) => name.startsWith("products.") && name.endsWith(".ts"),
  );
  const seeds = [];

  for (const file of files) {
    const source = readFileSync(join(SEED_DIR, file), "utf8");
    const blocks = source.split(/\n  \{\n/).slice(1);

    for (const block of blocks) {
      const id = block.match(/^\s*id: "([^"]+)"/m)?.[1];
      const tone = block.match(/^\s*tone: "([^"]+)"/m)?.[1];
      const art = block.match(/^\s*art: "([^"]+)"/m)?.[1];
      const imageCount = block.match(/^\s*imageCount: (\d+)/m)?.[1];
      if (!id || !tone || !art) {
        throw new Error(`Could not parse a product block in ${file} (id=${id ?? "?"})`);
      }
      seeds.push({ id, tone, art, imageCount: imageCount ? Number(imageCount) : IMAGES_PER_PRODUCT });
    }
  }

  return seeds;
}

const CATEGORY_ART = [
  { slug: "electronics", tone: "sky", art: "phone" },
  { slug: "beauty-personal-care", tone: "rose", art: "serum" },
  { slug: "fashion-accessories", tone: "amber", art: "bag" },
  { slug: "home-kitchen", tone: "orange", art: "cookware" },
  { slug: "health-wellness", tone: "emerald", art: "pills" },
  { slug: "sports-outdoors", tone: "violet", art: "dumbbell" },
  { slug: "baby-kids", tone: "rose", art: "toy" },
  { slug: "books-stationery", tone: "amber", art: "book" },
  { slug: "automotive", tone: "sky", art: "car-care" },
];

const BANNERS = [
  {
    id: "reseller-program",
    tone: "orange",
    art: "bag",
    title: "Start Reselling Today",
    subtitle: "Zero investment. Up to 40% profit on every order.",
  },
  {
    id: "electronics-sale",
    tone: "sky",
    art: "earbuds",
    title: "Electronics Week",
    subtitle: "Save up to 30% on audio, wearables and accessories.",
  },
  {
    id: "beauty-offer",
    tone: "rose",
    art: "lipstick",
    title: "Beauty Picks",
    subtitle: "Best-selling skincare and makeup, restocked weekly.",
  },
];

// --- Run ---------------------------------------------------------------------

function writeAll() {
  const seeds = parseSeeds();
  console.log(`Parsed ${seeds.length} product seeds.`);

  const productsDir = join(PUBLIC_DIR, "products");
  const categoriesDir = join(PUBLIC_DIR, "categories");
  const bannersDir = join(PUBLIC_DIR, "banners");

  for (const dir of [productsDir, categoriesDir, bannersDir]) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }

  let productFiles = 0;
  for (const seed of seeds) {
    for (let index = 0; index < seed.imageCount; index += 1) {
      const view = VIEWS[index % VIEWS.length];
      const svg = productSvg(seed.id, seed.tone, seed.art, { ...view, id: index + 1 });
      writeFileSync(join(productsDir, `${seed.id}-${index + 1}.svg`), svg);
      productFiles += 1;
    }
  }

  for (const category of CATEGORY_ART) {
    writeFileSync(
      join(categoriesDir, `${category.slug}.svg`),
      categorySvg(category.slug, category.tone, category.art),
    );
  }

  for (const banner of BANNERS) {
    writeFileSync(join(bannersDir, `${banner.id}.svg`), bannerSvg(banner));
  }

  console.log(`Wrote ${productFiles} product images to public/products/`);
  console.log(`Wrote ${CATEGORY_ART.length} category thumbnails to public/categories/`);
  console.log(`Wrote ${BANNERS.length} banners to public/banners/`);
}

writeAll();
