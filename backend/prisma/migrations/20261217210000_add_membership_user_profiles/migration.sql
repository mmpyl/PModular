ALTER TABLE "memberships"
ADD COLUMN "profile_name" TEXT,
ADD COLUMN "avatar_url" TEXT,
ADD COLUMN "theme" TEXT NOT NULL DEFAULT 'system';
