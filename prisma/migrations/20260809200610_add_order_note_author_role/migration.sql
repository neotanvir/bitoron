-- CreateEnum
CREATE TYPE "OrderNoteAuthorRole" AS ENUM ('ADMIN', 'RESELLER');

-- AlterTable
ALTER TABLE "OrderNote" ADD COLUMN     "authorRole" "OrderNoteAuthorRole" NOT NULL DEFAULT 'ADMIN';
