const { query, validationResult } = require("express-validator");

const VALID_CATEGORIES = [
  "Electronics",
  "Clothing",
  "Books",
  "Sports",
  "Home",
  "Beauty",
];

/**
 * Validation rules for GET /api/products
 */
const validateGetProducts = [
  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("limit must be an integer between 1 and 100")
    .toInt(),

  query("category")
    .optional()
    .isIn(VALID_CATEGORIES)
    .withMessage(`category must be one of: ${VALID_CATEGORIES.join(", ")}`),

  query("cursor")
    .optional()
    .isString()
    .withMessage("cursor must be a string"),

  // Middleware to send validation errors as a 400 response
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: "Invalid query parameters",
        details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
      });
    }
    next();
  },
];

module.exports = { validateGetProducts };
