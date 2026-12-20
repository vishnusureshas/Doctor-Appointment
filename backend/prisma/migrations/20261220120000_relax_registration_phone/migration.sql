-- Phone is optional contact data and is not used as a login identifier.
-- Multiple accounts (e.g. family members) may share the same phone number.
DROP INDEX IF EXISTS "users_phone_key";
