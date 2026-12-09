-- Sign-in is by emailed code only, but Auth cannot turn off password sign-up
-- without also stopping a first code sign-in. No password is ever stored, so a
-- password someone set on an address they do not own can never sign in.
CREATE FUNCTION kb.clear_password_hash() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.password_hash := NULL;
  RETURN NEW;
END;
$$;

CREATE TRIGGER kb_clear_password_hash BEFORE INSERT OR UPDATE ON auth.users
FOR EACH ROW WHEN (NEW.password_hash IS NOT NULL)
EXECUTE FUNCTION kb.clear_password_hash();

UPDATE auth.users SET password_hash = NULL WHERE password_hash IS NOT NULL;
