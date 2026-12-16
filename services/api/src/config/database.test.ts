
import { describe, it, expect, afterAll } from "vitest";
import { prisma } from "./database";

describe("Database connection", () => {
  it("should connect to PostgreSQL and execute a query", async () => {
    await expect(
      prisma.$queryRaw`SELECT 1`
    ).resolves.toBeDefined();
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});
