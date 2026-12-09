-- Local roles, scopes and settings, and no accounts: people sign in with an
-- emailed code. Migrations stay free of role names; seeds may use them.

INSERT INTO auth.roles (role) VALUES ('reader'), ('staff'), ('editor')
ON CONFLICT (role) DO NOTHING;

INSERT INTO kb.scopes (id, name) VALUES ('pro', 'Pro')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

UPDATE kb.settings SET site_title = 'Knowledge base';
