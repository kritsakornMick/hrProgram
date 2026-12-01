-- AlterTable
ALTER TABLE "background_check_authorization" ADD COLUMN     "consentToAddress" TEXT,
ADD COLUMN     "consentToName" TEXT,
ADD COLUMN     "grantorAddressNo" TEXT,
ADD COLUMN     "grantorDistrict" TEXT,
ADD COLUMN     "grantorIdExpiresAt" DATE,
ADD COLUMN     "grantorMoo" TEXT,
ADD COLUMN     "grantorName" TEXT,
ADD COLUMN     "grantorNationalId" TEXT,
ADD COLUMN     "grantorPhone" TEXT,
ADD COLUMN     "grantorProvince" TEXT,
ADD COLUMN     "grantorRoad" TEXT,
ADD COLUMN     "grantorSubdistrict" TEXT,
ADD COLUMN     "place" TEXT;
