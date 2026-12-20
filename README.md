# Team TraJectory Grassroots — Track & Field Management

A responsive React + Vite installable PWA with Supabase authentication and persistent PostgreSQL storage.

## Included
- Coach sign-in and account creation (Supabase Auth)
- Athlete registration
- Workout plan library
- Performance/PR history with best-record summary
- Competition records
- Supabase Row Level Security: each signed-in coach can only read/write their own rows
- PWA manifest and service-worker support

## 1. Create the database
1. Create a free project at https://supabase.com/.
2. Open **SQL Editor** in the Supabase dashboard.
3. Paste and run `supabase-setup.sql`.
4. In **Project Settings → API**, copy the Project URL and publishable/anon key.

## 2. Configure the app
1. Copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your project's values.
3. Never put a Supabase `service_role` key in this frontend app.

## 3. Run locally
Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

## 4. Deploy free
1. Push this folder to a private or public GitHub repository.
2. Import it into Netlify or Vercel.
3. Set build command to `npm run build` and publish/output directory to `dist`.
4. Add the two `VITE_SUPABASE_*` environment variables in the hosting dashboard, then deploy.
5. In Supabase **Authentication → URL Configuration**, set the Site URL to your deployed HTTPS URL and add that URL (and local dev URL) to Redirect URLs.
6. In Supabase Auth settings, decide whether email confirmation is required. For a coach-only app, keep sign-up closed after creating the coach account, or manually control who can register. The starter includes sign-up for initial account creation; don't share the public app link as an invitation to create accounts.

## Privacy notes
The website itself is public, but the app data is not public. All four tables have Row Level Security policies requiring `auth.uid() = user_id`. The frontend uses only the public anon/publishable key. Keep the service-role key private. For a strict single-coach deployment, create the coach account and then disable public sign-ups in Supabase Auth settings.

## PWA icons
The manifest expects `/pwa-192.png` and `/pwa-512.png`. Add square PNG icons at those paths before deployment. The app remains usable in a browser without them; icons are needed for a polished install experience.

## Current scope / next improvements
This is a deployable starter, not a fully audited production system. Before storing sensitive athlete information, use minimal necessary data, strong unique passwords, enable email confirmation or admin-controlled accounts, and test database policies. Planned next features: attendance, athlete-specific training assignment, meet entries/medals, CSV/PDF exports, richer progress charts, and account recovery.
