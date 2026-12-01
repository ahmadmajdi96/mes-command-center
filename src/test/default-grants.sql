-- Match the existing hosted database's default grants; tests still enforce table RLS.
alter default privileges in schema public grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on tables to anon, authenticated, service_role;
alter default privileges in schema public grant SELECT, UPDATE, USAGE on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant EXECUTE on functions to anon, authenticated, service_role;