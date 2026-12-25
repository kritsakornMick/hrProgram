-- AlterTable
ALTER TABLE "customer" ADD COLUMN     "marketingId" INTEGER,
ADD COLUMN     "marketingRevision" BIGINT;

-- CreateIndex
CREATE UNIQUE INDEX "customer_marketingId_key" ON "customer"("marketingId");
