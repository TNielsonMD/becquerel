-- Explicitly authorized initial global Radiopaedia mapping verifier.
update public.allowed_users
set can_manage_radiopaedia = true
where lower(trim(first_name)) = 'tanner'
  and lower(trim(last_name)) = 'nielson'
  and is_active = true;
