-- Admins: the earliest account (the site owner) becomes the first admin.
ALTER TABLE users ADD COLUMN is_admin boolean NOT NULL DEFAULT false;
UPDATE users SET is_admin = true WHERE id = (SELECT id FROM users ORDER BY created_at ASC LIMIT 1);

-- Gyms group walls. Existing walls move into a default gym so nothing is lost.
CREATE TABLE gyms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  location text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE walls ADD COLUMN gym_id uuid REFERENCES gyms (id) ON DELETE CASCADE;

INSERT INTO gyms (name, created_by)
SELECT 'Meine Halle', (SELECT created_by FROM walls ORDER BY created_at ASC LIMIT 1)
WHERE EXISTS (SELECT 1 FROM walls);

UPDATE walls SET gym_id = (SELECT id FROM gyms ORDER BY created_at ASC LIMIT 1) WHERE gym_id IS NULL;
ALTER TABLE walls ALTER COLUMN gym_id SET NOT NULL;
CREATE INDEX walls_gym_id_idx ON walls (gym_id, created_at DESC);

-- Deleting an account must not delete walls and boulders other people climb on.
ALTER TABLE walls ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE walls DROP CONSTRAINT walls_created_by_fkey;
ALTER TABLE walls ADD CONSTRAINT walls_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE boulders ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE boulders DROP CONSTRAINT boulders_created_by_fkey;
ALTER TABLE boulders ADD CONSTRAINT boulders_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;

CREATE TABLE likes (
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  boulder_id uuid NOT NULL REFERENCES boulders (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, boulder_id)
);
CREATE INDEX likes_boulder_id_idx ON likes (boulder_id);

CREATE TABLE playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX playlists_user_id_idx ON playlists (user_id, created_at DESC);

CREATE TABLE playlist_items (
  playlist_id uuid NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
  boulder_id uuid NOT NULL REFERENCES boulders (id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (playlist_id, boulder_id)
);
CREATE INDEX playlist_items_boulder_id_idx ON playlist_items (boulder_id);
