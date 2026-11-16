-- Projects: a boulder without a grade.
ALTER TABLE boulders ALTER COLUMN grade DROP NOT NULL;

-- Optional training style and whether matching on holds is allowed.
ALTER TABLE boulders ADD COLUMN kind text CHECK (kind IN ('max', 'tokt', 'endurance'));
ALTER TABLE boulders ADD COLUMN match_allowed boolean NOT NULL DEFAULT true;

-- Feedback left when logging: star rating and a grade suggestion (the comment is ascents.notes).
ALTER TABLE ascents ADD COLUMN rating smallint CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE ascents ADD COLUMN suggested_grade text;

-- Hold outlines of a wall: [{ "id": "...", "pts": [[x, y], ...] }] with coordinates from 0 to 1.
ALTER TABLE walls ADD COLUMN hold_shapes jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Admins of single gyms. Whoever created an existing gym keeps managing it.
CREATE TABLE gym_admins (
  gym_id uuid NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (gym_id, user_id)
);
CREATE INDEX gym_admins_user_id_idx ON gym_admins (user_id);

INSERT INTO gym_admins (gym_id, user_id)
SELECT id, created_by FROM gyms WHERE created_by IS NOT NULL
ON CONFLICT DO NOTHING;
