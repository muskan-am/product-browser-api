const { Router } = require("express");
const { getProducts } = require("../controllers/product.controller");
const { validateGetProducts } = require("../middleware/validators");

const router = Router();

/**
 * GET /api/products
 *
 * Query parameters:
 *   cursor   – opaque pagination token (base64-encoded JSON with created_at + id)
 *   limit    – page size, default 20, max 100
 *   category – filter by category (Electronics | Clothing | Books | Sports | Home | Beauty)
 */
router.get("/", validateGetProducts, getProducts);

module.exports = router;
