# Threat model

## Data handled

- Completed reading dates
- Preferred reminder time
- Notification permission/subscription data after cloud setup
- Optional email address after the user chooses cloud backup

Reading progress is private behavioral data even though it is low sensitivity.

## Current local-only boundary

- Completion dates and reminder preference are stored in versioned browser local storage.
- Persisted values are parsed defensively and invalid dates/settings are discarded.
- Reading references are static, validated application data.
- User-controlled persisted values are never inserted as HTML.
- The service worker caches only the explicit public app shell and reading data.
- No credentials, API keys, analytics, advertising, or third-party trackers are present.
- Clearing browser data or deleting the Home Screen app can remove local progress until optional cloud backup is connected.

## Cloud boundary before release

Cloud sync must use a user-scoped identity, row-level security, and least-privilege public credentials. The browser must never receive the Supabase service-role key or Web Push private key. Anonymous users must be isolated by `auth.uid()`, and optional email linking must not expose whether an address already exists.

Push subscriptions are secret-bearing delivery endpoints. They must be readable only by the owning user and the server-side reminder function. Logs must not contain endpoints, auth values, email addresses, or reading histories.

## Public side effects

- Sending a reminder notification is the only planned automated outbound side effect.
- Users explicitly choose a reminder time and grant browser notification permission.
- Disabling reminders must stop future sends and delete or deactivate the push subscription.
- App publication remains a separate approval gate.
