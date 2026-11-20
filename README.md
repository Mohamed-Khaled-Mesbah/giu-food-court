# GIU Food Court

GIU Food Court is a campus food ordering and pickup MVP for GIU students. It has a React Native student app for Android and iOS and a Next.js dashboard for restaurant teams.

The student app reads the Supabase development catalog, supports email sign-in, and saves pickup orders for signed-in users. Restaurant staff manage pickup orders for their assigned restaurants in the dashboard.

## Prerequisites

- **Node.js 24 LTS and npm 11 or newer.** On Windows, select **v24**, **Windows**, and your system architecture on the [Node.js download page](https://nodejs.org/en/download). Download and run the `.msi` installer. Keep the npm and PATH options enabled, then open a new PowerShell window. On macOS or Linux with `nvm`, run `nvm install` followed by `nvm use` from the repository root.
- **Git** for working with the repository. On Windows, use the [Git for Windows installer](https://git-scm.com/install/windows) if `git --version` fails.
- **A phone with Expo Go for SDK 58** for device testing, or a desktop browser for the web preview. Android Studio and Xcode are optional for simulator or emulator testing. Supabase CLI, Docker, and Expo CLI installed globally are unnecessary for the local preview.

Verify your tools and install dependencies once from the repository root:

```powershell
node --version
npm.cmd --version
git --version
npm.cmd ci
```

Use `npm` in place of `npm.cmd` on macOS or Linux. The `.cmd` form works in Windows PowerShell with the default script execution policy.

## Run locally

### Student app on a phone

1. Install an [Expo Go build compatible with SDK 58](https://expo.dev/go) on your Android phone or iPhone.
2. On iPhone, sign in to Expo Go and the Expo CLI with the same Expo account. Run `npm.cmd exec --workspace @giu/mobile -- expo login` from the repository root to sign in to the CLI. [Expo Go sign-in instructions](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/)
3. Connect your phone and computer to the same Wi-Fi network. From the repository root, run:

   ```powershell
   npm.cmd run dev:mobile
   ```

4. Scan the terminal QR code with Expo Go on Android or the Camera app on iPhone. After signing in, the home screen lists Courtyard Grill, Green Fork, and Study Break Café when the development seed is loaded.

If Expo Go reports a version mismatch, follow the [Expo Go compatibility instructions](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/) for your device. If the phone cannot reach Metro over Wi-Fi, try `npm.cmd run dev:mobile -- --tunnel`. Expo's tunnel requires a signed-in Expo CLI.

### Test student ordering on iPhone

1. Open the app in Expo Go. Tap **Sign in** and use a confirmed development test account. To register, tap **Create a student account**, confirm the email if prompted, then sign in. Supabase's built-in sender only delivers to authorized project team addresses. [Supabase development Auth testing](https://supabase.com/docs/guides/auth/testing-auth-flows)
2. Open a restaurant, add food, open the cart, and tap **Continue to checkout**.
3. Choose a pickup time and tap **Place Order**. When the server saves the order, copy its full reference from the confirmation. The initial status is **Pending Restaurant Acceptance**.
4. In `giu-food-court-dev` → **Table Editor** → `public.orders`, filter `id` by that reference. Check that `status` is `pending`. In `public.order_items`, filter `order_id` by the same reference and check the saved items, quantities, and prices.
5. Tap **View My Orders** to see the same reference and status. Use **Refresh** to recheck the database. A different test account will see its own orders.

Native sessions persist in Expo SecureStore. In the browser preview, sessions last for the current page. Checkout sends item IDs and quantities to the original `create_order` RPC and displays the database's saved prices. If a request times out, check **My Orders** before changing the cart. Retrying the same items, quantities, and pickup choice reuses the original order request key on that device.

For password recovery in Expo Go, tap **Forgot password?** and request a reset email. Enter its one-time code in the app. If you receive Supabase’s default email with a **Reset Password** button, press and hold it, choose **Copy Link**, and paste the original link into **Reset code or link** in the app. If you already tapped the button and Safari opened `localhost`, request a fresh email before copying. After setting a new password, sign in again. [Configure the reset email](supabase/README.md#password-reset-emails)

### Student app in a browser or emulator

- **Browser:** Run `npm.cmd run dev:mobile -- --web` and open the local URL printed by Expo, usually `http://localhost:8081`.
- **Android emulator on Windows:** Install [Android Studio](https://developer.android.com/studio) and Microsoft OpenJDK 17 (`winget install --id Microsoft.OpenJDK.17 -e`). In Android Studio's SDK Manager, install an Android SDK platform, SDK Platform-Tools, Build-Tools, and Android Emulator. Set the user variable `ANDROID_HOME` to the SDK directory shown in SDK Manager, usually `%LOCALAPPDATA%\Android\Sdk`, and add its `platform-tools` subdirectory to your user `Path`. Open a new PowerShell window and verify `java --version` and `adb --version`. Create and start a virtual device in Android Studio's Device Manager, then press `a` in the Expo terminal. See the [Expo Android emulator setup](https://docs.expo.dev/workflow/android-studio-emulator/) for SDK and device settings.
- **iOS Simulator on macOS:** Install Xcode from the Mac App Store, open it once, select its command-line tools under Xcode > Settings > Locations, and install an iOS Simulator runtime in Xcode settings. Open Simulator, run `npm run dev:mobile`, and press `i` in the Expo terminal. On Windows, use a physical iPhone with a compatible Expo Go build. [Expo iOS Simulator setup](https://docs.expo.dev/workflow/ios-simulator/)

### Restaurant dashboard

Copy `apps/dashboard/.env.example` to `apps/dashboard/.env.local` and set the development project URL and publishable key. Apply the [dashboard migrations and assign a staff account](supabase/README.md#restaurant-dashboard-setup). From the repository root in a separate terminal:

```powershell
npm.cmd run dev:dashboard
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and sign in with your assigned restaurant staff account.

## Repository layout

```text
apps/
  mobile/       Expo + React Native + TypeScript
  dashboard/    Next.js App Router + TypeScript
supabase/       Database, Auth, and Realtime architecture notes
```

npm workspaces share one root lockfile. The student app uses a typed `RestaurantCatalog` interface and a Supabase implementation in `apps/mobile/src/features/restaurants/`. Supabase image paths map to bundled food photos. Cart quantities and pickup selection live in memory until checkout. The dashboard keeps routes under `apps/dashboard/src/app/`. [Supabase architecture](supabase/README.md)

### Mobile Supabase configuration

Copy `apps/mobile/.env.example` to `apps/mobile/.env.local`. In the Supabase development project, copy the **Project URL** from **Connect** into `EXPO_PUBLIC_SUPABASE_URL` and the **Publishable key** from **Settings > API Keys** into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Reload the app in Expo Go after editing the file. [Supabase Expo setup](https://supabase.com/docs/guides/getting-started/quickstarts/expo-react-native)

Git ignores `.env` and `.env.local`. Expo embeds `EXPO_PUBLIC_` values in the mobile bundle, so use only the publishable key. The catalog requires these settings and a network connection. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)

## Checks

Run from the repository root:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build:dashboard
npm.cmd run build:mobile
```

The mobile build command exports Android, iOS, and web bundles. Device installation is a separate step. The current Android package and iOS bundle identifier, `com.giufoodcourt.student`, are development defaults to confirm before release.

The root `overrides` entry pins a patched `minimatch` for Expo's build tooling. Revisit it when Expo Fingerprint upgrades its dependency. [npm dependency advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)
