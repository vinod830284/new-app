-- Commerce v1: MRP (≥ price; discount % derived) and a rating summary per product.
-- Existing rows get MRP = price (no discount) before the column becomes NOT NULL; the seed sets the demo values.
ALTER TABLE "products" ADD COLUMN "mrp_minor" INTEGER,
ADD COLUMN "rating_avg" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "rating_count" INTEGER NOT NULL DEFAULT 0;
UPDATE "products" SET "mrp_minor" = "price_minor" WHERE "mrp_minor" IS NULL;
ALTER TABLE "products" ALTER COLUMN "mrp_minor" SET NOT NULL;
ALTER TABLE "products" ADD CONSTRAINT "products_mrp_gte_price" CHECK ("mrp_minor" >= "price_minor");
