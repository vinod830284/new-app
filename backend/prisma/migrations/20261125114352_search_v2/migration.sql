-- Search v2: full-text + trigram search, discount/popularity sort columns, recently viewed.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- discount_bps: basis points off MRP, generated so it can never drift from price/mrp (keyset-sortable, indexed).
ALTER TABLE "products" ADD COLUMN "discount_bps" INTEGER
  GENERATED ALWAYS AS (CASE WHEN "mrp_minor" > 0 THEN (("mrp_minor" - "price_minor")::bigint * 10000 / "mrp_minor")::integer ELSE 0 END) STORED,
ADD COLUMN "search_vector" tsvector;

-- search_vector: title (A), brand + category name (B), description (C). A generated column cannot read other
-- tables, so a trigger keeps it current (also when a brand or category is renamed).
CREATE FUNCTION products_search_vector_refresh() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."search_vector" :=
    setweight(to_tsvector('english', coalesce(NEW."title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce((SELECT "display_name" FROM "sellers" WHERE "id" = NEW."seller_id"), '') || ' ' ||
                                     coalesce((SELECT "name" FROM "categories" WHERE "id" = NEW."category_id"), '')), 'B') ||
    setweight(to_tsvector('english', coalesce(NEW."description", '')), 'C');
  RETURN NEW;
END $$;

CREATE TRIGGER products_search_vector_trg BEFORE INSERT OR UPDATE OF "title", "description", "seller_id", "category_id"
  ON "products" FOR EACH ROW EXECUTE FUNCTION products_search_vector_refresh();

CREATE FUNCTION products_search_vector_touch_seller() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "products" SET "title" = "title" WHERE "seller_id" = NEW."id";
  RETURN NULL;
END $$;
CREATE TRIGGER sellers_search_vector_trg AFTER UPDATE OF "display_name" ON "sellers"
  FOR EACH ROW WHEN (OLD."display_name" IS DISTINCT FROM NEW."display_name") EXECUTE FUNCTION products_search_vector_touch_seller();

CREATE FUNCTION products_search_vector_touch_category() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "products" SET "title" = "title" WHERE "category_id" = NEW."id";
  RETURN NULL;
END $$;
CREATE TRIGGER categories_search_vector_trg AFTER UPDATE OF "name" ON "categories"
  FOR EACH ROW WHEN (OLD."name" IS DISTINCT FROM NEW."name") EXECUTE FUNCTION products_search_vector_touch_category();

-- Backfill existing rows (fires the trigger).
UPDATE "products" SET "title" = "title";

-- CreateTable
CREATE TABLE "recently_viewed" (
    "user_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "viewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recently_viewed_pkey" PRIMARY KEY ("user_id","product_id")
);

-- CreateIndex
CREATE INDEX "recently_viewed_user_id_viewed_at_idx" ON "recently_viewed"("user_id", "viewed_at");

-- CreateIndex
CREATE INDEX "products_rating_count_id_idx" ON "products"("rating_count", "id");

-- CreateIndex
CREATE INDEX "products_discount_bps_id_idx" ON "products"("discount_bps", "id");

-- CreateIndex
CREATE INDEX "products_search_vector_idx" ON "products" USING GIN ("search_vector");

-- CreateIndex
CREATE INDEX "products_title_trgm_idx" ON "products" USING GIN ("title" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recently_viewed" ADD CONSTRAINT "recently_viewed_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
