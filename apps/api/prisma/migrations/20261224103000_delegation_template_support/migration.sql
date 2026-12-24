-- AlterTable: allow delegating either an active session or a saved attendance template
ALTER TABLE "session_delegations" ALTER COLUMN "session_id" DROP NOT NULL;
ALTER TABLE "session_delegations" ADD COLUMN "template_id" INTEGER;

-- AddForeignKey
ALTER TABLE "session_delegations"
ADD CONSTRAINT "session_delegations_template_id_fkey"
FOREIGN KEY ("template_id") REFERENCES "attendance_templates"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
