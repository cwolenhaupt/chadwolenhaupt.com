# Cloud setup checklist

Do not publish secrets into the website repository.

## Owner steps

1. Create a free Supabase project owned by Chad.
2. Enable Email magic-link auth.
3. Run `supabase/schema.sql` in the Supabase SQL editor.
4. Create a private environment file outside the published site, for local wiring only:
   - `VITE_SUPABASE_URL` or plain public URL
   - public anon key only
5. Generate Web Push VAPID keys.
6. Store the VAPID private key only in Supabase Edge Function secrets.
7. Deploy a scheduled Edge Function that:
   - reads reminder-enabled users for the current local hour
   - sends Web Push payloads
   - never logs email, endpoints, or auth secrets

## App wiring after credentials exist

- Optional passwordless sign-in
- Merge local completed dates into the signed-in account
- Sync reminder preference and timezone
- Register/unregister push subscription
- Keep local-first behavior when signed out

## Hard rules

- Browser never receives the service-role key.
- Row Level Security stays enabled on every user table.
- No analytics SDKs.
- Publication of the live website remains a separate Chad approval gate.
