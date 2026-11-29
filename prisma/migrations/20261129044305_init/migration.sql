-- CreateTable
CREATE TABLE "Performance" (
    "id" SERIAL NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dtype" TEXT,
    "eventSite" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "rawPeriod" TEXT,
    "contactPoint" TEXT,
    "url" TEXT,
    "imageUrl" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Performance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Slot" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "layout" TEXT NOT NULL DEFAULT 'carousel',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Slot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlotItem" (
    "id" SERIAL NOT NULL,
    "slotId" INTEGER NOT NULL,
    "performanceId" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "SlotItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Performance_externalId_key" ON "Performance"("externalId");

-- CreateIndex
CREATE INDEX "Performance_dtype_idx" ON "Performance"("dtype");

-- CreateIndex
CREATE INDEX "Performance_startDate_endDate_idx" ON "Performance"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "Slot_position_startAt_endAt_idx" ON "Slot"("position", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "SlotItem_slotId_sortOrder_idx" ON "SlotItem"("slotId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "SlotItem_slotId_performanceId_key" ON "SlotItem"("slotId", "performanceId");

-- AddForeignKey
ALTER TABLE "SlotItem" ADD CONSTRAINT "SlotItem_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "Slot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlotItem" ADD CONSTRAINT "SlotItem_performanceId_fkey" FOREIGN KEY ("performanceId") REFERENCES "Performance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
