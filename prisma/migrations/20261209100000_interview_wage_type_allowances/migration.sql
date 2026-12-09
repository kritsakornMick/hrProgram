-- AlterTable
ALTER TABLE "interview" ADD COLUMN "wageType" TEXT;

-- CreateTable
CREATE TABLE "interview_allowance" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "unit" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interview_allowance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "interview_allowance_interviewId_idx" ON "interview_allowance"("interviewId");

-- AddForeignKey
ALTER TABLE "interview_allowance" ADD CONSTRAINT "interview_allowance_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "interview"("id") ON DELETE CASCADE ON UPDATE CASCADE;
