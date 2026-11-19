# Supabase architecture

Both apps run on local source data in Phase 1. This directory will hold versioned PostgreSQL migrations and local development configuration once Supabase is introduced.

## PostgreSQL

| Tables | Responsibility |
| --- | --- |
| `profiles` | Minimal application profile keyed to `auth.users`. |
| `restaurants`, `restaurant_memberships` | Restaurant records and staff assignments, with a role per membership. |
| `menu_items` | Catalog, availability, and prices owned by a restaurant. |
| `orders`, `order_items` | Orders scoped to a student and one restaurant, with quantities and prices captured at checkout. |

Enable row-level security (RLS) on every table exposed by the Data API and grant access by operation. Students can read published catalog entries and their own orders. Verified staff can access only the restaurants to which they have active memberships. Restrict membership changes to an authorized administrative operation. Test policies with two students, staff assigned to different restaurants, and an unauthenticated request before importing real data.

When ordering is introduced, enforce availability, restaurant ownership, price calculation, and status transitions in server-side transactions. Use an idempotency key to make checkout retries safe, and validate totals from trusted menu prices. Store price snapshots with the order items. Generate TypeScript database types from migrations and share them between the apps when they have a real consumer.

## Authentication and credentials

- Use Supabase Auth. Confirm the student identity verification process with GIU before choosing an email-domain rule or a campus identity provider. Derive restaurant access from database memberships provisioned through an authorized staff process.
- Use platform-protected storage for mobile credentials with a supported session storage adapter. Use Supabase's cookie-based SSR integration for Next.js and verify the authenticated user and their permissions on protected routes and mutations. Keep RLS active for user-scoped server requests.
- Use a Supabase publishable key in Expo and browser bundles. Treat all `EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` values as public. Supabase secret or legacy `service_role` keys bypass RLS and belong only in a server-managed secret store when a privileged task genuinely needs them. [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)
- Keep development and production projects separate when provisioning environments. Keep personal data and production snapshots out of local fixtures and logs.

## Realtime pickup updates

Use private Realtime Broadcast channels for committed order changes. Authorize student topics by order ownership and restaurant topics by active staff membership with policies on `realtime.messages`. Publish only the identifiers and status data needed to update the relevant view. Refresh from PostgreSQL on reconnect to recover a missed update. [Supabase Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)
