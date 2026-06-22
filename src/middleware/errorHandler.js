/**
 * Global Express error handler.
 * Catches anything passed to next(err).
 */
function errorHandler(err, req, res, next) {
  console.error("Unhandled error:", err);

  // Prisma known request errors (e.g. unique constraint, not found)
  if (err.code && err.code.startsWith("P")) {
    return res.status(400).json({
      error: "Database error",
      code: err.code,
      message: err.message,
    });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: err.message || "Internal server error",
  });
}

module.exports = { errorHandler };
