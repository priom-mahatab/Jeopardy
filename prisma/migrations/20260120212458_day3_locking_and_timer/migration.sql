-- AlterTable
ALTER TABLE `GameQuestion` ADD COLUMN `lockedAt` DATETIME(3) NULL,
    ADD COLUMN `timerEndsAt` DATETIME(3) NULL;
