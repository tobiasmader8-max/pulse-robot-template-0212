CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  username text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE walls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  image_key text NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  created_by uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE boulders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wall_id uuid NOT NULL REFERENCES walls (id) ON DELETE CASCADE,
  name text NOT NULL,
  grade text NOT NULL,
  description text NOT NULL DEFAULT '',
  holds jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX boulders_wall_id_idx ON boulders (wall_id, created_at DESC);

CREATE TABLE ascents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boulder_id uuid NOT NULL REFERENCES boulders (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  style text NOT NULL CHECK (style IN ('flash', 'top', 'project')),
  attempts integer,
  notes text NOT NULL DEFAULT '',
  climbed_at date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ascents_boulder_id_idx ON ascents (boulder_id);
CREATE INDEX ascents_user_id_idx ON ascents (user_id, climbed_at DESC);
