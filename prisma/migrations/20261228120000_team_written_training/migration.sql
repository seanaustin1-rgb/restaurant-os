-- CreateEnum
CREATE TYPE "TeamModuleStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- AlterTable
ALTER TABLE "TeamLesson" ADD COLUMN     "body" TEXT;

-- AlterTable
ALTER TABLE "TeamModule" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "status" "TeamModuleStatus" NOT NULL DEFAULT 'DRAFT';

-- CreateTable
CREATE TABLE "TeamQuizQuestion" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" TEXT[],
    "answerIndex" INTEGER,
    "explanation" TEXT,

    CONSTRAINT "TeamQuizQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamQuizAttempt" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "lessonVersion" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamQuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamQuizQuestion_restaurantId_idx" ON "TeamQuizQuestion"("restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "TeamQuizQuestion_lessonId_position_key" ON "TeamQuizQuestion"("lessonId", "position");

-- CreateIndex
CREATE INDEX "TeamQuizAttempt_restaurantId_membershipId_lessonId_createdA_idx" ON "TeamQuizAttempt"("restaurantId", "membershipId", "lessonId", "createdAt");

-- CreateIndex
CREATE INDEX "TeamQuizAttempt_lessonId_restaurantId_idx" ON "TeamQuizAttempt"("lessonId", "restaurantId");

-- AddForeignKey
ALTER TABLE "TeamQuizQuestion" ADD CONSTRAINT "TeamQuizQuestion_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamQuizQuestion" ADD CONSTRAINT "TeamQuizQuestion_lessonId_restaurantId_fkey" FOREIGN KEY ("lessonId", "restaurantId") REFERENCES "TeamLesson"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamQuizAttempt" ADD CONSTRAINT "TeamQuizAttempt_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamQuizAttempt" ADD CONSTRAINT "TeamQuizAttempt_membershipId_restaurantId_fkey" FOREIGN KEY ("membershipId", "restaurantId") REFERENCES "TeamMembership"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamQuizAttempt" ADD CONSTRAINT "TeamQuizAttempt_lessonId_restaurantId_fkey" FOREIGN KEY ("lessonId", "restaurantId") REFERENCES "TeamLesson"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Draft imports may lack a marked answer. Publishing must require one.
ALTER TABLE "TeamQuizQuestion" ADD CONSTRAINT "TeamQuizQuestion_options_check"
CHECK (cardinality("options") BETWEEN 2 AND 6 AND "position" >= 0
AND ("answerIndex" IS NULL OR ("answerIndex" >= 0 AND "answerIndex" < cardinality("options"))));
ALTER TABLE "TeamQuizAttempt" ADD CONSTRAINT "TeamQuizAttempt_score_check"
CHECK ("score" BETWEEN 0 AND 100 AND "lessonVersion" >= 1);
ALTER TABLE "TeamQuizQuestion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TeamQuizAttempt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TeamLesson" ADD COLUMN "moduleOnly" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "passMark" INTEGER NOT NULL DEFAULT 80 CHECK ("passMark" BETWEEN 1 AND 100);
ALTER TABLE "TeamLessonProgress" ADD COLUMN "readAt" TIMESTAMP(3);
