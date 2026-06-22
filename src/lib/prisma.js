const { PrismaClient } = require("@prisma/client");

// Reuse a single PrismaClient instance across the app.
// In development, attach it to the global object to prevent
// creating a new connection pool on every hot-reload.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "warn", "error"]
        : ["warn", "error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

module.exports = prisma;
