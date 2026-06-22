const productService = require("../services/product.service");

/**
 * GET /api/products
 *
 * Returns a paginated list of products sorted newest first.
 *
 * Query params:
 *   cursor   {string}  - Pagination cursor from previous response
 *   limit    {number}  - Page size (1-100, default 20)
 *   category {string}  - Filter by category
 */
async function getProducts(req, res, next) {
  try {
    const { cursor, category } = req.query;
    const limit = req.query.limit ?? 20; // already coerced to int by validator

    const result = await productService.getProducts({
      cursor,
      limit: Number(limit),
      category,
    });

    res.json({
      data: result.data,
      pagination: {
        limit: result.limit,
        nextCursor: result.nextCursor,
        hasMore: result.nextCursor !== null,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProducts };
