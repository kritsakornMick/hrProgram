-- CreateTable
CREATE TABLE "customer_vehicle_accident" (
    "id" SERIAL NOT NULL,
    "vehicleId" INTEGER NOT NULL,
    "occurredAt" DATE NOT NULL,
    "location" TEXT,
    "driverName" TEXT,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_vehicle_accident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_vehicle_file" (
    "id" SERIAL NOT NULL,
    "vehicleId" INTEGER NOT NULL,
    "accidentId" INTEGER,
    "filePath" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_vehicle_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "customer_vehicle_accident_vehicleId_idx" ON "customer_vehicle_accident"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "customer_vehicle_file_filePath_key" ON "customer_vehicle_file"("filePath");

-- CreateIndex
CREATE INDEX "customer_vehicle_file_vehicleId_idx" ON "customer_vehicle_file"("vehicleId");

-- CreateIndex
CREATE INDEX "customer_vehicle_file_accidentId_idx" ON "customer_vehicle_file"("accidentId");

-- AddForeignKey
ALTER TABLE "customer_vehicle_accident" ADD CONSTRAINT "customer_vehicle_accident_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "customer_vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_vehicle_file" ADD CONSTRAINT "customer_vehicle_file_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "customer_vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_vehicle_file" ADD CONSTRAINT "customer_vehicle_file_accidentId_fkey" FOREIGN KEY ("accidentId") REFERENCES "customer_vehicle_accident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

