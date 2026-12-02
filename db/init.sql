CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE, display_name varchar(80) NOT NULL, password_hash text NOT NULL,
  role varchar(16) NOT NULL DEFAULT 'caregiver' CHECK (role IN ('caregiver','dependent','admin')),
  dark_mode boolean NOT NULL DEFAULT false, font_scale numeric NOT NULL DEFAULT 1.0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS consents (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose varchar(32) NOT NULL CHECK (purpose IN ('health','chat','community')),
  granted boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,purpose)
);
CREATE TABLE IF NOT EXISTS moods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood smallint NOT NULL CHECK(mood BETWEEN 1 AND 5), stress smallint NOT NULL CHECK(stress BETWEEN 1 AND 5),
  wellbeing smallint CHECK(wellbeing BETWEEN 1 AND 5), triggers text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS moods_user_date ON moods(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode varchar(20) NOT NULL DEFAULT 'listen', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  direction varchar(16) NOT NULL CHECK(direction IN ('user','assistant','safety')),
  body_encrypted text NOT NULL, source varchar(24) NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_date ON messages(created_at);
CREATE TABLE IF NOT EXISTS trust_contacts (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name varchar(120) NOT NULL, phone varchar(32) NOT NULL
);
CREATE TABLE IF NOT EXISTS emergency_files (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, payload_encrypted text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sos_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  origin varchar(24) NOT NULL DEFAULT 'button', action varchar(24) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS post_sos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  happened varchar(500), feeling varchar(500), next_step varchar(500), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reminders (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false, time_of_day char(5) NOT NULL DEFAULT '21:00',
  minutes smallint NOT NULL DEFAULT 2, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text varchar(400) NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alerts_user_date ON alerts(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar(160) NOT NULL, kind varchar(60) NOT NULL,
  council varchar(80) NOT NULL DEFAULT 'Madeira', phone varchar(40), website text, description text,
  verified_at date, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sos_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(32) UNIQUE NOT NULL,
  name varchar(160) NOT NULL, number varchar(40) NOT NULL, purpose varchar(200) NOT NULL,
  verified_at date, active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sos_contacts(code,name,number,purpose)
VALUES ('112','Emergência 112','112','Perigo imediato'),
       ('sns24','SNS 24','808242424','Orientação em saúde'),
       ('1411','Linha 1411','1411','Prevenção do suicídio')
ON CONFLICT (code) DO NOTHING;
CREATE TABLE IF NOT EXISTS community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname varchar(80) NOT NULL, body varchar(1200) NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), post_id uuid NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(post_id,reporter_id)
);
-- Only sourced from established public assistance services. Validate periodically before production release.
INSERT INTO resources(name,kind,council,phone,website,description,verified_at)
SELECT * FROM (VALUES
('Emergência 112','Emergência','Portugal','112',NULL::text,'Número europeu de emergência; chamadas dependem de cobertura telefónica.',NULL::date),
('SNS 24','Saúde','Portugal','808 24 24 24','https://www.sns24.gov.pt/','Linha de orientação em saúde.',NULL::date),
('Linha de Prevenção do Suicídio 1411','Apoio psicológico','Portugal','1411',NULL::text,'Linha nacional de prevenção do suicídio e apoio psicológico.',NULL::date)
) AS v(name,kind,council,phone,website,description,verified_at)
WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE r.name=v.name);
