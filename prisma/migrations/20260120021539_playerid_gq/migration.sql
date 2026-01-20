/*
  Warnings:

  - You are about to drop the column `selectedByPlayer` on the `GameQuestion` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `GameQuestion` DROP COLUMN `selectedByPlayer`,
    ADD COLUMN `selectedByPlayerId` INTEGER NULL;
