-- DropForeignKey
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_userId_fkey";

-- CreateIndex
CREATE INDEX "applicant_appliedAt_idx" ON "applicant"("appliedAt");

-- CreateIndex
CREATE INDEX "customer_endDate_idx" ON "customer"("endDate");

-- CreateIndex
CREATE INDEX "interview_startDate_idx" ON "interview"("startDate");

-- CreateIndex
CREATE INDEX "interview_probationEndDate_idx" ON "interview"("probationEndDate");

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
