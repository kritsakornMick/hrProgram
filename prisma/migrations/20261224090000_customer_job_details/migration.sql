-- AlterTable
ALTER TABLE "customer" ADD COLUMN     "awardedMonth" INTEGER,
ADD COLUMN     "awardedYear" INTEGER,
ADD COLUMN     "customerType" TEXT,
ADD COLUMN     "dailyPenaltyPercent" DECIMAL(6,3),
ADD COLUMN     "jobType" TEXT,
ADD COLUMN     "workingHours" TEXT;

-- CreateTable
CREATE TABLE "customer_worker" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "interviewId" INTEGER,
    "name" TEXT NOT NULL,
    "position" TEXT,
    "startDate" DATE,
    "endDate" DATE,
    "equipment" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_worker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_vehicle" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "plateNo" TEXT NOT NULL,
    "plateProvince" TEXT,
    "vehicleType" TEXT,
    "brand" TEXT,
    "model" TEXT,
    "color" TEXT,
    "modelYear" INTEGER,
    "chassisNo" TEXT,
    "engineNo" TEXT,
    "withDriver" BOOLEAN,
    "driverName" TEXT,
    "monthlyRent" DECIMAL(12,2),
    "vatType" TEXT,
    "taxExpiresAt" DATE,
    "compulsoryInsuranceExpiresAt" DATE,
    "insuranceCompany" TEXT,
    "insurancePolicyNo" TEXT,
    "insuranceExpiresAt" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_tor_file" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "filePath" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_tor_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "customer_worker_interviewId_idx" ON "customer_worker"("interviewId");

-- CreateIndex
CREATE UNIQUE INDEX "customer_worker_customerId_interviewId_key" ON "customer_worker"("customerId", "interviewId");

-- CreateIndex
CREATE INDEX "customer_vehicle_customerId_idx" ON "customer_vehicle"("customerId");

-- CreateIndex
CREATE INDEX "customer_tor_file_customerId_idx" ON "customer_tor_file"("customerId");

-- CreateIndex
CREATE INDEX "customer_awardedYear_awardedMonth_idx" ON "customer"("awardedYear", "awardedMonth");

-- AddForeignKey
ALTER TABLE "customer_worker" ADD CONSTRAINT "customer_worker_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_worker" ADD CONSTRAINT "customer_worker_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "interview"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_vehicle" ADD CONSTRAINT "customer_vehicle_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_tor_file" ADD CONSTRAINT "customer_tor_file_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

