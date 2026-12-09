CREATE SCHEMA kb;

CREATE TABLE kb.visibility_levels (
  value text PRIMARY KEY,
  comment text
);

INSERT INTO kb.visibility_levels (value, comment) VALUES
  ('public', 'Anyone, signed in or not'),
  ('external', 'Signed-in end users'),
  ('internal', 'Staff');

CREATE FUNCTION kb.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TABLE kb.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(title) > 0),
  description text,
  position integer NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'internal'
    REFERENCES kb.visibility_levels (value) ON UPDATE CASCADE ON DELETE RESTRICT,
  scope_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER categories_set_updated_at BEFORE UPDATE ON kb.categories
FOR EACH ROW EXECUTE FUNCTION kb.set_updated_at();

CREATE TABLE kb.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL
    REFERENCES kb.categories (id) ON UPDATE CASCADE ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(title) > 0),
  summary text,
  body_md text NOT NULL DEFAULT '',
  visibility text NOT NULL DEFAULT 'internal'
    REFERENCES kb.visibility_levels (value) ON UPDATE CASCADE ON DELETE RESTRICT,
  scope_id text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  position integer NOT NULL DEFAULT 0,
  author_id uuid,
  updated_by uuid,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', title), 'A')
    || setweight(to_tsvector('english', coalesce(summary, '')), 'B')
    || setweight(to_tsvector('english', body_md), 'C')
  ) STORED,
  UNIQUE (category_id, slug)
);

CREATE INDEX pages_category_id_idx ON kb.pages (category_id);
CREATE INDEX pages_scope_id_idx ON kb.pages (scope_id);
CREATE INDEX pages_search_idx ON kb.pages USING gin (search);

CREATE FUNCTION kb.set_published_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER pages_set_published_at BEFORE INSERT OR UPDATE ON kb.pages
FOR EACH ROW EXECUTE FUNCTION kb.set_published_at();

CREATE TRIGGER pages_set_updated_at BEFORE UPDATE ON kb.pages
FOR EACH ROW EXECUTE FUNCTION kb.set_updated_at();

CREATE TABLE kb.page_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL
    REFERENCES kb.pages (id) ON UPDATE CASCADE ON DELETE CASCADE,
  user_id uuid,
  helpful boolean NOT NULL,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, user_id)
);

CREATE TABLE kb.page_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL
    REFERENCES kb.pages (id) ON UPDATE CASCADE ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN (
    'host_table',
    'host_relationship',
    'host_permission',
    'host_function',
    'host_run_service',
    'host_config',
    'runbook',
    'example',
    'manual'
  )),
  ref text NOT NULL CHECK (length(ref) > 0),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  fingerprint text,
  generated_at timestamptz,
  generator_version text
);

CREATE INDEX page_sources_page_id_idx ON kb.page_sources (page_id);

-- A page or category with a scope_id is visible only to the users granted that
-- scope, through the scope_grants relationship.
CREATE TABLE kb.scopes (
  id text PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE kb.user_scopes (
  user_id uuid NOT NULL,
  scope_id text NOT NULL
    REFERENCES kb.scopes (id) ON UPDATE CASCADE ON DELETE CASCADE,
  PRIMARY KEY (user_id, scope_id)
);

CREATE INDEX user_scopes_scope_id_idx ON kb.user_scopes (scope_id);

CREATE TABLE kb.settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  site_title text NOT NULL DEFAULT 'Knowledge base',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO kb.settings (id) VALUES (true);

CREATE TRIGGER settings_set_updated_at BEFORE UPDATE ON kb.settings
FOR EACH ROW EXECUTE FUNCTION kb.set_updated_at();

CREATE FUNCTION kb.search_pages(q text) RETURNS SETOF kb.pages
LANGUAGE sql STABLE AS $$
  SELECT p.*
  FROM kb.pages AS p
  WHERE p.search @@ websearch_to_tsquery('english', q)
  ORDER BY ts_rank(p.search, websearch_to_tsquery('english', q)) DESC, p.title, p.id
$$;
