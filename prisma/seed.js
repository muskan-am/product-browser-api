/**
 * Seed script: inserts 200,000 products using bulk inserts for performance.
 *
 * Strategy:
 * - Split 200,000 rows into batches of 2,000 records.
 * - Each batch is sent as a single createMany() call (one SQL INSERT per batch).
 * - This avoids the N+1 overhead of individual inserts and keeps memory usage low.
 */

const { PrismaClient, Prisma } = require("@prisma/client");
const { randomUUID } = require("crypto");

const prisma = new PrismaClient();

const CATEGORIES = [
  "Electronics",
  "Clothing",
  "Books",
  "Sports",
  "Home",
  "Beauty",
];

const PRODUCT_NAMES = {
  Electronics: [
    "Wireless Headphones",
    "Bluetooth Speaker",
    "Smart Watch",
    "Laptop Stand",
    "USB-C Hub",
    "Mechanical Keyboard",
    "Gaming Mouse",
    "4K Monitor",
    "Webcam HD",
    "Portable Charger",
    "Smart TV",
    "Noise Cancelling Earbuds",
    "Tablet Pro",
    "Digital Camera",
    "Smart Home Hub",
  ],
  Clothing: [
    "Cotton T-Shirt",
    "Slim Fit Jeans",
    "Running Shorts",
    "Hoodie",
    "Polo Shirt",
    "Chino Pants",
    "Windbreaker Jacket",
    "Fleece Pullover",
    "Cargo Shorts",
    "Denim Jacket",
    "Compression Leggings",
    "Puffer Vest",
    "Linen Shirt",
    "Track Pants",
    "Bomber Jacket",
  ],
  Books: [
    "Clean Code",
    "The Pragmatic Programmer",
    "Design Patterns",
    "Atomic Habits",
    "Deep Work",
    "Zero to One",
    "Sapiens",
    "The Lean Startup",
    "Rich Dad Poor Dad",
    "Thinking Fast and Slow",
    "The Phoenix Project",
    "Refactoring",
    "Domain-Driven Design",
    "System Design Interview",
    "Introduction to Algorithms",
  ],
  Sports: [
    "Yoga Mat",
    "Resistance Bands",
    "Dumbbells Set",
    "Foam Roller",
    "Jump Rope",
    "Pull-Up Bar",
    "Gym Bag",
    "Water Bottle",
    "Running Shoes",
    "Cycling Helmet",
    "Tennis Racket",
    "Basketball",
    "Swimming Goggles",
    "Kettlebell",
    "Protein Shaker",
  ],
  Home: [
    "Coffee Maker",
    "Air Purifier",
    "Robot Vacuum",
    "Desk Lamp",
    "Throw Pillow",
    "Scented Candle",
    "Cast Iron Skillet",
    "French Press",
    "Bamboo Cutting Board",
    "Storage Organizer",
    "Electric Kettle",
    "Plant Pot",
    "Door Mat",
    "Wall Clock",
    "Bed Sheets Set",
  ],
  Beauty: [
    "Face Moisturizer",
    "Vitamin C Serum",
    "Sunscreen SPF50",
    "Lip Balm",
    "Shampoo",
    "Conditioner",
    "Body Lotion",
    "Eye Cream",
    "Facial Cleanser",
    "Toner",
    "Sheet Mask",
    "Hair Oil",
    "Nail Polish",
    "Perfume",
    "Beard Balm",
  ],
};

/**
 * Generates a random price between min and max with 2 decimal places.
 */
function randomPrice(min, max) {
  return new Prisma.Decimal(
    (Math.random() * (max - min) + min).toFixed(2)
  );
}

/**
 * Generates a batch of product objects ready for Prisma createMany.
 * created_at is spread across the last 2 years so pagination ordering is realistic.
 */
function generateBatch(batchSize, batchIndex, totalBatches) {
  const now = Date.now();
  const twoYearsMs = 2 * 365 * 24 * 60 * 60 * 1000;

  const products = [];

  for (let i = 0; i < batchSize; i++) {
    const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
    const names = PRODUCT_NAMES[category];
    const baseName = names[Math.floor(Math.random() * names.length)];
    const suffix = Math.floor(Math.random() * 9000) + 1000; // 4-digit suffix for uniqueness

    // Spread created_at evenly across 2 years with small random jitter
    const progress = (batchIndex * batchSize + i) / (totalBatches * batchSize);
    const jitter = Math.random() * 60 * 1000; // up to 1 minute jitter
    const createdAt = new Date(now - twoYearsMs * (1 - progress) + jitter);

    products.push({
      id: randomUUID(),
      name: `${baseName} ${suffix}`,
      category,
      price: randomPrice(5, 2000),
      created_at: createdAt,
      updated_at: createdAt,
    });
  }

  return products;
}

async function main() {
  const TOTAL = 200_000;
  const BATCH_SIZE = 2_000;
  const TOTAL_BATCHES = TOTAL / BATCH_SIZE;

  console.log(`🌱 Starting seed: ${TOTAL.toLocaleString()} products in ${TOTAL_BATCHES} batches of ${BATCH_SIZE}...`);

  // Clear existing data
  console.log("🗑️  Clearing existing products...");
  await prisma.product.deleteMany();

  const startTime = Date.now();

  for (let batch = 0; batch < TOTAL_BATCHES; batch++) {
    const data = generateBatch(BATCH_SIZE, batch, TOTAL_BATCHES);

    await prisma.product.createMany({ data });

    if ((batch + 1) % 10 === 0 || batch === TOTAL_BATCHES - 1) {
      const inserted = (batch + 1) * BATCH_SIZE;
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const pct = ((inserted / TOTAL) * 100).toFixed(1);
      console.log(`  ✓ Inserted ${inserted.toLocaleString()} / ${TOTAL.toLocaleString()} (${pct}%) — ${elapsed}s elapsed`);
    }
  }

  const total = await prisma.product.count();
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n✅ Seeding complete! ${total.toLocaleString()} products in the database. Total time: ${elapsed}s`);
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
