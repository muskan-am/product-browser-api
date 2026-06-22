const prisma = require("../lib/prisma");
const { encodeCursor, decodeCursor } = require("../utils/cursor");

const DEFAULT_LIMIT = 20;

/**
 * Fetches a page of products using cursor-based pagination.
 *
 * WHY CURSOR PAGINATION (not OFFSET)?
 * ─────────────────────────────────────────────────────────────────────────────
 * OFFSET pagination (LIMIT 20 OFFSET 40) has two critical problems at scale:
 *
 * 1. Performance degrades as offset grows.
 *    PostgreSQL must scan and discard all rows before the offset even if it
 *    never returns them. At OFFSET 100,000 the DB touches 100,020 rows to
 *    return 20. With 200,000 rows this becomes painfully slow.
 *
 * 2. Data instability when new rows are inserted.
 *    If a new product is inserted while a user is browsing, every existing
 *    row shifts by one position. A user on page 5 will either skip a product
 *    or see a duplicate — both are silent data integrity bugs.
 *
 * CURSOR PAGINATION solves both problems:
 * - The query uses a WHERE clause anchored to the last-seen item's
 *   (created_at, id). This lets PostgreSQL use the composite index to jump
 *   directly to the correct position — no scanning of skipped rows.
 * - The cursor is stable: inserting new products at the top does NOT shift
 *   the position of older rows. A user browsing will never see duplicates
 *   or miss products.
 *
 * COMPOSITE (created_at, id) CURSOR:
 *   created_at alone is not unique (two products can be created at the same
 *   millisecond). Appending the UUID id makes the cursor globally unique
 *   and deterministic without requiring a sequence column.
 *
 *   The WHERE clause for "rows after the cursor" is:
 *     (created_at < cursor.created_at)
 *     OR (created_at = cursor.created_at AND id < cursor.id)
 *
 *   This is a "seek predicate" / "keyset pagination" pattern.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * @param {{ cursor?: string, limit?: number, category?: string }} options
 * @returns {{ data: Product[], nextCursor: string|null, limit: number }}
 */
async function getProducts({ cursor, limit = DEFAULT_LIMIT, category } = {}) {
  // ── 1. Decode cursor ──────────────────────────────────────────────────────
  let cursorData = null;
  if (cursor) {
    cursorData = decodeCursor(cursor);
    if (!cursorData) {
      const error = new Error("Invalid cursor value");
      error.status = 400;
      throw error;
    }
  }

  // ── 2. Build WHERE clause ─────────────────────────────────────────────────
  //
  // Prisma does not support multi-column seek predicates natively with its
  // cursor API (it only does simple id-based cursors). We use a raw WHERE
  // expression via Prisma.$queryRaw for the seek predicate and a regular
  // findMany for the standard first-page case.
  //
  // When a cursor IS present we use $queryRaw so we can express:
  //   (created_at, id) < (cursor.created_at, cursor.id)
  // which is equivalent to the verbose OR form and is handled by the
  // composite index in one efficient index scan.

  let products;

  if (!cursorData) {
    // ── First page — no cursor ──────────────────────────────────────────────
    products = await prisma.product.findMany({
      where: category ? { category } : undefined,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit,
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        created_at: true,
        updated_at: true,
      },
    });
  } else {
    // ── Subsequent pages — apply seek predicate ─────────────────────────────
    //
    // The seek predicate uses PostgreSQL row-value comparison:
    //   (created_at, id) < (cursor_created_at, cursor_id)
    //
    // This is semantically identical to:
    //   created_at < cursor_created_at
    //   OR (created_at = cursor_created_at AND id < cursor_id)
    //
    // but the row-value form allows PostgreSQL to use the composite index
    // (created_at DESC, id DESC) with a single Index Scan instead of two
    // separate range scans joined by OR.
    //
    // Note: UUIDs are compared lexicographically which gives a consistent
    // stable ordering when timestamps collide.

    const { Prisma } = require("@prisma/client");

    const categoryFilter = category
      ? Prisma.sql`AND category = ${category}::"Category"`
      : Prisma.empty;

    products = await prisma.$queryRaw`
      SELECT
        id::text,
        name,
        category::text,
        price,
        created_at,
        updated_at
      FROM products
      WHERE
        (created_at, id::text) < (${new Date(cursorData.created_at)}, ${cursorData.id})
        ${categoryFilter}
      ORDER BY created_at DESC, id DESC
      LIMIT ${limit}
    `;

    // $queryRaw returns Decimal as string for price — normalise to match findMany
    products = products.map((p) => ({
      ...p,
      price: p.price,
    }));
  }

  // ── 3. Build nextCursor ───────────────────────────────────────────────────
  // If we got exactly `limit` rows there may be more. Encode the last row.
  // If we got fewer rows, we're on the last page — return null.
  const nextCursor =
    products.length === limit
      ? encodeCursor({
          created_at: products[products.length - 1].created_at,
          id: products[products.length - 1].id,
        })
      : null;

  return {
    data: products,
    nextCursor,
    limit,
  };
}

module.exports = { getProducts };
