CREATE TYPE "ShrinkageReason" AS ENUM ('VENCIMIENTO', 'DANIO', 'DESCOMPOSICION', 'ROBO', 'OTROS');

CREATE TABLE "shrinkage_records" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "recordNumber" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "batchId" TEXT,
    "reason" "ShrinkageReason" NOT NULL,
    "quantity" DECIMAL(15,4) NOT NULL,
    "unitCost" DECIMAL(12,4) NOT NULL,
    "totalLoss" DECIMAL(12,2) NOT NULL,
    "lossPercent" DECIMAL(5,2),
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "stockMovementId" TEXT,
    "recordedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shrinkage_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "shrinkage_records_stockMovementId_key" ON "shrinkage_records"("stockMovementId");
CREATE INDEX "shrinkage_records_organizationId_idx" ON "shrinkage_records"("organizationId");
CREATE INDEX "shrinkage_records_productId_idx" ON "shrinkage_records"("productId");
CREATE INDEX "shrinkage_records_batchId_idx" ON "shrinkage_records"("batchId");
CREATE INDEX "shrinkage_records_reason_idx" ON "shrinkage_records"("reason");
CREATE INDEX "shrinkage_records_occurredAt_idx" ON "shrinkage_records"("occurredAt");

ALTER TABLE "shrinkage_records" ADD CONSTRAINT "shrinkage_records_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "shrinkage_records" ADD CONSTRAINT "shrinkage_records_batchId_fkey"
FOREIGN KEY ("batchId") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shrinkage_records" ADD CONSTRAINT "shrinkage_records_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shrinkage_records" ADD CONSTRAINT "shrinkage_records_stockMovementId_fkey"
FOREIGN KEY ("stockMovementId") REFERENCES "stock_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
