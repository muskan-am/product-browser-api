# Products API

A production-ready Node.js REST API for browsing a product catalog, built with **Express.js**, **PostgreSQL**, and **Prisma ORM**.

---

## Why Cursor-Based Pagination?

This API uses **cursor-based (keyset) pagination** instead of traditional `OFFSET` pagination. Here's why that matters:

### The problem with OFFSET

```sql
-- What OFFSET pagination does internally:
SELECT * FROM products ORDER BY created_at DESC LIMIT 20 OFFSET 100000;
-- PostgreSQL must scan 100,020 rows to return only 20.
```

Two concrete problems:

1. **Performance degrades linearly with depth.** To show page 5,000 (OFFSET 100,000), PostgreSQL scans and discards 100,000 rows it never returns. With 200,000 products this becomes noticeably slow and gets worse the deeper users scroll.

2. **Data instability when new products are inserted.** If a new product arrives while a user is on page 3, every product shifts one position forward. The user will either **see a duplicate** (the same product at the bottom of page 2 and top of page 3) or **skip a product** entirely — both are silent bugs.

### How cursor pagination fixes this

Instead of "skip N rows", we anchor to the last item the user saw:

```sql
-- Cursor pagination seek predicate:
SELECT * FROM products
WHERE (created_at, id) < ('2024-05-01T12:00:00Z', 'abc-uuid')
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

- PostgreSQL uses the **composite index** `(created_at DESC, id DESC)` to jump directly to the cursor position — no rows are scanned and discarded.
- Inserting new products at the top **does not shift** existing rows. Users browsing older products are completely unaffected.

### Why a composite (created_at, id) cursor?

`created_at` alone is not unique — two products can be created at the same millisecond. Adding the `id` (UUID) makes the cursor **globally unique and deterministic**, so no products are ever skipped or duplicated even when timestamps collide.

---

## Tech Stack

| Layer        | Choice                            |
|--------------|-----------------------------------|
| Runtime      | Node.js 18+                       |
| Framework    | Express.js 4                      |
| ORM          | Prisma 5                          |
| Database     | PostgreSQL 14+                    |
| Validation   | express-validator                 |

---

## Project Structure

```
products-api/
├── prisma/
│   ├── schema.prisma        # Database schema & indexes
│   └── seed.js              # Bulk-insert 200,000 products
├── src/
│   ├── app.js               # Express app setup
│   ├── server.js            # Entry point
│   ├── controllers/
│   │   └── product.controller.js
│   ├── services/
│   │   └── product.service.js   # Pagination logic lives here
│   ├── routes/
│   │   └── product.routes.js
│   ├── middleware/
│   │   ├── validators.js        # Input validation
│   │   └── errorHandler.js
│   ├── utils/
│   │   └── cursor.js            # Encode / decode pagination cursors
│   └── lib/
│       └── prisma.js            # Singleton Prisma client
├── .env.example
├── package.json
└── README.md
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+ running locally (or a connection string)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set your PostgreSQL connection string:

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/products_db?schema=public"
PORT=3000
NODE_ENV=development
```

### 3. Run database migration

```bash
npm run db:migrate
```

This creates the `products` table with all indexes.

### 4. Generate Prisma client

```bash
npm run db:generate
```

### 5. Seed 200,000 products

```bash
npm run db:seed
```

This inserts 200,000 products using batches of 2,000 rows per `INSERT` statement. Typically completes in 30–90 seconds depending on your hardware.

### 6. Start the server

```bash
# Development (with hot reload)
npm run dev

# Production
npm start
```

---

## API Reference

### `GET /api/products`

Returns a paginated list of products sorted **newest first**.

#### Query Parameters

| Parameter  | Type     | Required | Default | Description                                         |
|------------|----------|----------|---------|-----------------------------------------------------|
| `limit`    | integer  | No       | 20      | Number of products per page (1–100)                 |
| `category` | string   | No       | —       | Filter: `Electronics`, `Clothing`, `Books`, `Sports`, `Home`, `Beauty` |
| `cursor`   | string   | No       | —       | Opaque token from previous response's `nextCursor`  |

#### Response

```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Wireless Headphones 4821",
      "category": "Electronics",
      "price": "149.99",
      "created_at": "2024-05-01T12:34:56.789Z",
      "updated_at": "2024-05-01T12:34:56.789Z"
    }
    // ... 19 more
  ],
  "pagination": {
    "limit": 20,
    "nextCursor": "eyJjcmVhdGVkX2F0IjoiMjAyNC0wNS0wMVQxMjozNDo1Ni43ODlaIiwiaWQiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAifQ",
    "hasMore": true
  }
}
```

When `hasMore` is `false`, `nextCursor` is `null` — you are on the last page.

#### Paginating through results

```
# Page 1 (no cursor)
GET /api/products?limit=20

# Page 2 (pass nextCursor from page 1)
GET /api/products?limit=20&cursor=<nextCursor from page 1>

# Page 3
GET /api/products?limit=20&cursor=<nextCursor from page 2>

# With category filter (cursor is scoped — always include the same category filter)
GET /api/products?limit=20&category=Electronics
GET /api/products?limit=20&category=Electronics&cursor=<nextCursor>
```

#### Error Responses

```json
// 400 – invalid query parameter
{
  "error": "Invalid query parameters",
  "details": [{ "field": "limit", "message": "limit must be an integer between 1 and 100" }]
}

// 400 – invalid cursor
{
  "error": "Invalid cursor value"
}
```

---

## Database Indexes

```sql
-- Powers the default (no filter) sorted pagination
CREATE INDEX ON products (created_at DESC, id DESC);

-- Powers category-filtered pagination
CREATE INDEX ON products (category, created_at DESC, id DESC);
```

Both indexes are defined in `prisma/schema.prisma` and created automatically by `prisma migrate`.

---

## npm Scripts

| Script           | Description                                     |
|------------------|-------------------------------------------------|
| `npm run dev`    | Start with nodemon (hot reload)                 |
| `npm start`      | Start in production mode                        |
| `npm run db:migrate` | Apply migrations to the database           |
| `npm run db:generate` | Regenerate Prisma client                  |
| `npm run db:seed` | Insert 200,000 products                        |
| `npm run db:reset` | Drop all data and re-run migrations           |
| `npm run db:studio` | Open Prisma Studio (visual DB browser)      |
