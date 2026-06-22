/**
 * Cursor encoding / decoding utilities.
 *
 * The cursor encodes the LAST item's (created_at, id) pair so the next query
 * can continue strictly after that position.
 *
 * We use base64url to make the cursor URL-safe and opaque to the client.
 * The client should treat it as an opaque token and never construct it manually.
 *
 * Format (before encoding): JSON string  →  { "created_at": "<ISO string>", "id": "<uuid>" }
 */

/**
 * Encodes a cursor object to a base64url string.
 * @param {{ created_at: Date|string, id: string }} cursorData
 * @returns {string}
 */
function encodeCursor(cursorData) {
  const json = JSON.stringify({
    created_at:
      cursorData.created_at instanceof Date
        ? cursorData.created_at.toISOString()
        : cursorData.created_at,
    id: cursorData.id,
  });
  return Buffer.from(json).toString("base64url");
}

/**
 * Decodes a base64url cursor string back to an object.
 * Returns null if the cursor is invalid — the caller should treat this as
 * a bad request rather than silently starting from the beginning.
 *
 * @param {string} cursorStr
 * @returns {{ created_at: string, id: string } | null}
 */
function decodeCursor(cursorStr) {
  try {
    const json = Buffer.from(cursorStr, "base64url").toString("utf-8");
    const parsed = JSON.parse(json);

    if (
      typeof parsed.id !== "string" ||
      typeof parsed.created_at !== "string" ||
      isNaN(Date.parse(parsed.created_at))
    ) {
      return null;
    }

    return { created_at: parsed.created_at, id: parsed.id };
  } catch {
    return null;
  }
}

module.exports = { encodeCursor, decodeCursor };
