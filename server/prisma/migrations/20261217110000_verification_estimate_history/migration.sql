-- CreateEnum
CREATE TYPE "EstimateDecisionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "technician_profiles"
ADD COLUMN "verificationSubmittedAt" TIMESTAMPTZ(3),
ADD COLUMN "verificationReviewedAt" TIMESTAMPTZ(3),
ADD COLUMN "verificationReviewedById" TEXT;

UPDATE "technician_profiles"
SET "verificationSubmittedAt" = "createdAt",
    "verificationReviewedAt" = CASE
        WHEN "listingStatus" = 'PENDING' THEN NULL
        ELSE "updatedAt"
    END;

-- CreateTable
CREATE TABLE "technician_verification_reviews" (
    "id" TEXT NOT NULL,
    "technicianId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "status" "ListingStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "technician_verification_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technician_verification_reviews_technicianId_createdAt_idx"
ON "technician_verification_reviews"("technicianId", "createdAt");

-- AddForeignKey
ALTER TABLE "technician_profiles"
ADD CONSTRAINT "technician_profiles_verificationReviewedById_fkey"
FOREIGN KEY ("verificationReviewedById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_verification_reviews"
ADD CONSTRAINT "technician_verification_reviews_technicianId_fkey"
FOREIGN KEY ("technicianId") REFERENCES "technician_profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_verification_reviews"
ADD CONSTRAINT "technician_verification_reviews_reviewerId_fkey"
FOREIGN KEY ("reviewerId") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "quotations"
ADD COLUMN "currentRevisionId" TEXT;

-- CreateTable
CREATE TABLE "quotation_revisions" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "inspectionAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "labourAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "partsAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "otherAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "otherDescription" TEXT,
    "estimatedTotal" DECIMAL(10,2) NOT NULL,
    "notes" TEXT,
    "validUntil" TIMESTAMPTZ(3),
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedById" TEXT NOT NULL,
    "decisionStatus" "EstimateDecisionStatus" NOT NULL DEFAULT 'PENDING',
    "decisionAt" TIMESTAMPTZ(3),
    "customerResponse" TEXT,
    "decidedById" TEXT,

    CONSTRAINT "quotation_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quotation_revisions_quotationId_version_key"
ON "quotation_revisions"("quotationId", "version");

-- CreateIndex
CREATE INDEX "quotation_revisions_quotationId_submittedAt_idx"
ON "quotation_revisions"("quotationId", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_currentRevisionId_key"
ON "quotations"("currentRevisionId");

-- AddForeignKey
ALTER TABLE "quotation_revisions"
ADD CONSTRAINT "quotation_revisions_quotationId_fkey"
FOREIGN KEY ("quotationId") REFERENCES "quotations"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_revisions"
ADD CONSTRAINT "quotation_revisions_submittedById_fkey"
FOREIGN KEY ("submittedById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_revisions"
ADD CONSTRAINT "quotation_revisions_decidedById_fkey"
FOREIGN KEY ("decidedById") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill existing quotations as pending revision 1.
INSERT INTO "quotation_revisions" (
    "id",
    "quotationId",
    "version",
    "inspectionAmount",
    "labourAmount",
    "partsAmount",
    "otherAmount",
    "otherDescription",
    "estimatedTotal",
    "notes",
    "validUntil",
    "submittedAt",
    "submittedById",
    "decisionStatus"
)
SELECT
    md5(q."id" || ':' || random()::text || ':' || clock_timestamp()::text),
    q."id",
    1,
    q."inspectionAmount",
    q."labourAmount",
    q."partsAmount",
    q."otherAmount",
    q."otherDescription",
    q."estimatedTotal",
    q."notes",
    q."validUntil",
    q."createdAt",
    tp."userId",
    'PENDING'
FROM "quotations" AS q
INNER JOIN "bookings" AS b ON b."id" = q."bookingId"
INNER JOIN "technician_profiles" AS tp ON tp."id" = b."technicianId";

-- Point each current quotation at its backfilled revision.
UPDATE "quotations" AS q
SET "currentRevisionId" = r."id"
FROM "quotation_revisions" AS r
WHERE r."quotationId" = q."id"
  AND r."version" = 1;

-- AddForeignKey
ALTER TABLE "quotations"
ADD CONSTRAINT "quotations_currentRevisionId_fkey"
FOREIGN KEY ("currentRevisionId") REFERENCES "quotation_revisions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
