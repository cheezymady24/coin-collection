# Admin login setup (Supabase, free plan)

The site works without this (it reads `data/graded.json` and `data/raw.json`).
Follow these steps once to get a real admin login with live add / edit / delete.

1. Create a free account at https://supabase.com and click **New project**. Choose any name and a strong
   database password (save it somewhere; this site never needs it). Wait until the project is ready.
2. Open **SQL Editor** -> **New query**, paste everything from `supabase/schema.sql`, and click **Run**.
   (Edit the admin email in that file first if you want a different admin.)
3. Open **Authentication -> Sign In / Providers** and turn **Off** "Allow new users to sign up".
4. Open **Authentication -> Users -> Add user -> Create new user**. Use your admin email and a password you choose.
   Tick "Auto Confirm User".
5. Open **Project Settings -> API**. Copy the **Project URL** and the **anon public** key into `config.js`.
   Never use the `service_role` key.
6. Push the changes (`git add .`, `git commit -m "Connect Supabase"`, `git push`).
7. Open `https://cheezymady24.github.io/coin-collection/admin.html`, sign in, and click
   **Import existing coins into the database** once.

After that, log in on the Admin page and the Edit / Delete / Add controls and the total value appear
on every page for you only. Visitors can only read.

Backups: the Admin page has a **Download a backup (JSON)** button. Free Supabase projects have no automatic backups.
