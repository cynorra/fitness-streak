-- Hardening: anon (not logged in) must not call these SECURITY DEFINER helpers. Idempotent. Run in Supabase SQL editor.
-- has_consent(p_user, ...) let anyone probe whether any user id has given health-data consent.
revoke all on function public.has_consent(uuid, text) from public, anon;
grant execute on function public.has_consent(uuid, text) to authenticated;
-- Slots are only needed by logged-in clients booking an appointment.
revoke all on function public.get_available_slots(uuid, date, date) from public, anon;
grant execute on function public.get_available_slots(uuid, date, date) to authenticated;
