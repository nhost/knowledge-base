-- Dropping the trigger by name needs ownership of auth.users, which the role
-- that applies migrations lacks; dropping its function takes the trigger too.
DROP FUNCTION kb.clear_password_hash() CASCADE;
