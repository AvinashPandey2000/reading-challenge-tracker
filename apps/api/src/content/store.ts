import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { BookContent } from "./paginate.js";
import { CATALOG, type CatalogBook } from "../catalog.js";

interface StoredContent extends BookContent {
  id: string;
  title?: string;
  author?: string;
}

const here = dirname(fileURLToPath(import.meta.url));

/**
 * Demo stand-ins: the challenge books that are still in copyright have no text here. With
 * DEMO_STAND_INS=1 (used on the public demo) each one opens a public-domain book on a similar
 * theme instead, and the UI labels it clearly as a stand-in.
 */
export const STAND_INS: Readonly<Record<string, string>> = {
  "the-hobbit": "the-wind-in-the-willows",
  matilda: "alices-adventures-in-wonderland",
  "a-brief-history-of-time": "walden",
  "the-diary-of-a-young-girl": "the-story-of-my-life",
};

/**
 * Reader text.
 * - Public-domain books: apps/api/content/<bookId>.json (committed; built by scripts/build-content.mts).
 * - Optional local override: apps/api/content/local/override.json (git- and docker-ignored; created by
 *   scripts/import-local-book.mts from a PDF you own). While it exists, EVERY book opens that text.
 */
export class ContentStore {
  private cache = new Map<string, StoredContent | null>();
  readonly dir: string;
  readonly override: StoredContent | null;
  readonly standIns: boolean;

  /**
   * @param opts.overridePath  path of the local override file; `null` disables it (tests).
   *        Defaults to $CONTENT_OVERRIDE or <dir>/local/override.json. CONTENT_OVERRIDE="" disables it.
   */
  constructor(opts: { dir?: string; overridePath?: string | null; standIns?: boolean } = {}) {
    this.dir = opts.dir ?? process.env.CONTENT_DIR ?? resolve(here, "../../content");
    const fromEnv = process.env.CONTENT_OVERRIDE;
    const overridePath = opts.overridePath !== undefined ? opts.overridePath : fromEnv === "" ? null : (fromEnv ?? join(this.dir, "local", "override.json"));
    this.override = overridePath && existsSync(overridePath) ? (JSON.parse(readFileSync(overridePath, "utf8")) as StoredContent) : null;
    this.standIns = opts.standIns ?? process.env.DEMO_STAND_INS === "1";
  }

  /** The public-domain book a copyrighted book opens in the demo, if stand-ins are on. */
  standInFor(book: CatalogBook): CatalogBook | null {
    if (this.override || book.readable || !this.standIns) return null;
    const id = STAND_INS[book.id];
    return CATALOG.find((b) => b.id === id && b.readable) ?? null;
  }

  private load(id: string): StoredContent | null {
    if (!this.cache.has(id)) {
      const path = join(this.dir, `${id}.json`);
      this.cache.set(id, existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as StoredContent) : null);
    }
    return this.cache.get(id) ?? null;
  }

  /** Content for a book, or null if it can't be read in the app. */
  get(book: CatalogBook): StoredContent | null {
    if (this.override) return this.override;
    if (!book.readable) {
      const standIn = this.standInFor(book);
      return standIn ? this.load(standIn.id) : null;
    }
    return this.load(book.id);
  }

  /**
   * Shown in the UI when the text isn't the book's own: the local override (same for every book),
   * or a demo stand-in for a book that is still in copyright.
   */
  note(book?: CatalogBook): string | null {
    if (this.override) return `Reading “${this.override.title ?? "local text"}” (local demo text) for every book.`;
    const standIn = book ? this.standInFor(book) : null;
    return standIn
      ? `“${book!.title}” is still in copyright, so this demo opens a public-domain stand-in: “${standIn.title}” by ${standIn.author}.`
      : null;
  }
}
