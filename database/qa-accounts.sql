-- Accounts for the automated tests only. They live under @qa.timetracker.test, so running seed.sql again
-- leaves them alone, and the tests never change the demo accounts' hours. Safe to run again: existing
-- accounts stay as they are. The password is the same public demo password.

do $$
declare
  c_password constant text := 'TimeTracker-2026';
  person record;
begin
  for person in
    select * from (values
      ('20000000-0000-4000-8000-000000000001'::uuid, 'qa-employee',  'QA Test Employee', 'employee'::public.user_role),
      ('20000000-0000-4000-8000-000000000002'::uuid, 'qa-employee2', 'QA Test Colleague', 'employee'::public.user_role),
      ('20000000-0000-4000-8000-000000000003'::uuid, 'qa-manager',   'QA Test Manager',  'manager'::public.user_role),
      ('20000000-0000-4000-8000-000000000004'::uuid, 'qa-admin',     'QA Test Admin',    'admin'::public.user_role)
    ) as people (id, key, name, role)
  loop
    continue when exists (select 1 from auth.users where id = person.id);

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', person.id, 'authenticated', 'authenticated',
      person.key || '@qa.timetracker.test', extensions.crypt(c_password, extensions.gen_salt('bf', 10)), now(),
      '{"provider": "email", "providers": ["email"]}', jsonb_build_object('name', person.name),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      person.id::text, person.id,
      jsonb_build_object('sub', person.id::text, 'email', person.key || '@qa.timetracker.test', 'email_verified', true),
      'email', now(), now(), now()
    );
    update public.profiles set role = person.role where id = person.id;
  end loop;
end $$;
