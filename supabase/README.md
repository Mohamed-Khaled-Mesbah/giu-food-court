# Supabase database foundation

The Expo app saves checkout submissions through `create_order`. The dashboard uses Supabase Auth and restaurant assignments to manage pickup orders.

| File | Purpose |
| --- | --- |
| [`20261120090000_create_food_court_schema.sql`](migrations/20261120090000_create_food_court_schema.sql) | Creates the eight application tables, constraints, indexes, grants, and RLS policies. |
| [`20261120090100_add_order_workflow.sql`](migrations/20261120090100_add_order_workflow.sql) | Adds authenticated order and status RPCs and the status audit trigger. |
| [`20261120100000_restaurant_order_management.sql`](migrations/20261120100000_restaurant_order_management.sql) | Adds preparation estimates, rejection reasons, and `manage_order`. The new RPC requires a current order version and enforces the missing workflow inputs. |
| [`20261120100100_private_order_updates.sql`](migrations/20261120100100_private_order_updates.sql) | Sends private refresh signals for placements, status transitions, and estimate changes. |
| [`seed.sql`](seed.sql) | Fictional development data for three restaurants, six categories, and nine menu items. Image paths are relative to `apps/mobile/assets`. |

## Apply to the development project

1. Open PowerShell in the repository root. In the Supabase Dashboard, open your **development** project and copy its project reference, the segment after `/project/` in the Dashboard URL.
2. Sign in and link the CLI to that project. If prompted for the database password, enter it at the CLI prompt.

   ```powershell
   $devProjectRef = Read-Host 'Development project reference'
   npx.cmd supabase login
   npx.cmd supabase link --project-ref $devProjectRef
   ```

3. Preview the migrations. Confirm the target and review the pending versions listed above.

   ```powershell
   npx.cmd supabase db push --remote=$devProjectRef --dry-run
   ```

4. Apply the schema. Add `--include-seed` to this command if you want the fictional menus in the development project.

   ```powershell
   npx.cmd supabase db push --remote=$devProjectRef
   ```

5. Confirm the applied versions in the remote migration history. In **Table Editor**, verify the eight `public` tables. With the optional seed, the three catalog tables should contain 3 restaurants, 6 categories, and 9 items.

   ```powershell
   npx.cmd supabase migration list --remote=$devProjectRef
   ```

[Supabase CLI migration reference](https://supabase.com/docs/reference/cli/supabase-db-push)

## Restaurant dashboard setup

1. In the `giu-food-court-dev` SQL Editor, run the [read-only dashboard migration preflight](validation/dashboard_migration_preflight.sql). Continue when every row reports `ready = true`. In **Realtime → Settings**, keep Realtime enabled and turn off **Allow public access to channels**. Both app subscriptions use private channels. This setting is project-wide and disconnects current Realtime clients. [Supabase Realtime settings](https://supabase.com/docs/guides/realtime/settings)
2. Open PowerShell at the repo root. Use the project reference for `giu-food-court-dev` and verify the target. Run the dry-run first and continue only if it lists `20261120100000_restaurant_order_management.sql` followed by `20261120100100_private_order_updates.sql`. The existing catalog and orders are used as-is.

   ```powershell
   $devProjectRef = Read-Host 'Development project reference'
   npx.cmd supabase db push --remote=$devProjectRef --dry-run
   npx.cmd supabase db push --remote=$devProjectRef
   npx.cmd supabase migration list --remote=$devProjectRef
   ```

3. In that project, open **Authentication → Users**, select your existing confirmed test account, and copy its user UUID. In **Table Editor → restaurants**, copy the `id` of one fictional restaurant, such as Courtyard Grill.
4. Open [the staff assignment SQL](development/assign_single_restaurant_staff.sql). Replace the two placeholders with the copied UUIDs. Run the full block in **SQL Editor** using the `postgres` role. The block is safe to rerun for that pair and fails if the account already has another assignment.
5. In **Table Editor → restaurant_staff**, filter `user_id` by the test account UUID and verify the one row points to your selected restaurant.
6. Configure `apps/dashboard/.env.local` from its `.env.example` using the development project URL and publishable key. Run `npm.cmd run dev:dashboard` and open `http://127.0.0.1:3000`. Use the assigned test account's normal Supabase email and password.
7. Place an order for that restaurant from a student session. In the dashboard, select it and accept with a prep estimate or reject with a reason. Open **My Orders** on the phone to see the saved change. To test isolation, sign into the dashboard with a student account that has no staff assignment. It should show the staff access message.

The dashboard keeps every active order in its queue up to the Data API's row limit, plus the 30 most recent completed or cancelled orders. Multiple assignments show a restaurant selector. New restaurants use the same tables and membership records.

## Load the fictional catalog from SQL Editor

1. Open `giu-food-court-dev` in the Supabase Dashboard. The two schema migrations must already be applied.
2. Open **SQL Editor**, create a new query, and paste the entire [`seed.sql`](seed.sql) file, including `begin;` and `commit;`.
3. Click **Run**. An error rolls back all inserts from that run. Each rerun skips existing fixture IDs and preserves edits to their rows.
4. In **Table Editor**, select the `public` schema and check `restaurants`, `menu_categories`, and `menu_items`. Starting from empty tables, expect 3 restaurants, 6 categories, and 9 items.

## Access and order workflow

- Anonymous requests and signed-in users can read published restaurants, categories, and items. An item can remain visible while sold out. New catalog entries are unpublished by default.
- A buyer can read their own orders, lines, and status history. Staff access also requires a row in `restaurant_staff` for the order's restaurant. A trusted database operator assigns or revokes that membership. Profile editing is limited to the owner's display name, and neither user metadata nor profile data grants privileges.
- `create_order` takes `p_restaurant_id`, `p_items` (an array of `{ "menu_item_id": "<item UUID>", "quantity": 2 }`), `p_pickup_minutes` (`15`, `30`, or `45`), and `p_idempotency_key` (a caller-generated UUID). The function derives the buyer from the signed-in session and locks the relevant catalog rows while validating availability and pricing the order. It saves the item names and unit prices in integer EGP piastres. The pickup total equals the subtotal.
- Generate one request key per checkout intent and reuse it on retry. The same buyer and key return the same order for equivalent items and pickup choice, regardless of line order. Reusing that key for a changed request returns a conflict.
- `manage_order` requires an assigned staff member and compares the supplied `updated_at` to the locked order. Staff can advance `pending → accepted → preparing → ready → completed` or cancel from `pending`, `accepted`, or `preparing`. Rejecting a pending order uses `cancelled` with a required reason, which the apps display as **Rejected**. Acceptance requires an estimate, and staff can update it while the order is accepted or preparing. `completed` and `cancelled` are terminal. The existing status trigger records committed state changes with the actor and timestamp. The previous `transition_order_status` RPC is unavailable to app roles so it cannot skip the new input checks.
- Orders and audit events reference the corresponding Auth users. Account deletion is restricted while those records reference the account. Define a retention or anonymization policy before adopting account deletion in the app.

## Local validation

On a fresh local Supabase stack, run the following commands from the repository root. The SQL checks use the fictional catalog and roll back all test users, assignments, orders, and temporary policies. Before running `private_order_updates.sql`, connect a client to the local Realtime service so it creates the current message partition.

```powershell
npx.cmd supabase start
npx.cmd supabase db query --file supabase/validation/order_security.sql
npx.cmd supabase db query --file supabase/validation/restaurant_scope.sql
npx.cmd supabase db query --file supabase/validation/private_order_updates.sql
```

## Authentication and credentials

- The order RPCs require a permanent Supabase Auth account. Confirm the student identity verification process with GIU before choosing an email-domain rule or a campus identity provider.
- Use platform-protected storage for mobile credentials with a supported session storage adapter. Use Supabase's cookie-based SSR integration for Next.js and verify the authenticated user and their permissions on protected routes and mutations. Keep RLS active for user-scoped server requests.
- Use a Supabase publishable key in Expo and browser bundles. Treat all `EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` values as public. Supabase secret or legacy `service_role` keys bypass RLS and belong only in a server-managed secret store when a privileged task genuinely needs them. [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)
- Keep development and production projects separate when provisioning environments. Keep personal data and production snapshots out of local fixtures and logs.

## Password reset emails

In the development project, open **Authentication → Emails → Reset password**. If email templates are editable, paste the contents of [the recovery template](templates/recovery.html) into the HTML body and save. Request a fresh reset email in the mobile app to receive the one-time code. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

New Free projects using Supabase’s default email sender may have locked templates. The app also accepts the original link from the default email. Press and hold **Reset Password**, choose **Copy Link**, and paste it into **Reset code or link**. If you opened the link first and reached `localhost`, request a fresh email. [Supabase template availability](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)

## Realtime pickup updates

The dashboard listens on a private restaurant topic. My Orders listens on a private buyer topic. Messages carry no order data and tell the client to re-read the order under RLS. Realtime can add its own message ID. Both screens refresh when the channel reconnects and every 15 seconds while open, so delayed Realtime delivery does not block updates.

Removing a staff assignment takes effect on database reads and updates immediately. Supabase can cache the already-open WebSocket's permission to receive these signals until token refresh, expiration, or reconnect. If signal reception must stop immediately, disconnect Realtime clients while revoking the assignment. [Supabase Realtime authorization](https://supabase.com/docs/guides/realtime/authorization) · [Realtime settings](https://supabase.com/docs/guides/realtime/settings)
