ALTER TABLE "user_skill_assets"
  ADD COLUMN IF NOT EXISTS "authoring_purpose" TEXT NOT NULL DEFAULT 'text';
