# Energy Passport – v1 (Be-One, "Feel the Energy")

Static website + Supabase. Employees open a personal link (no login), fill in the Energy Twin form and rank the three Be-One visit slots. An admin runs the matching and the slot assignment afterwards.

Files: `index.html` (employees), `admin.html` (control room), `js/`, `css/`, `supabase/schema.sql`, `employees-template.csv`.

## Try it first (demo mode)
`js/config.js` ships with `DEMO: true`: open `index.html` in a browser, no backend needed. Sample codes: sara, tom, nora, bram … Data stays in the browser only.

## Go live
1. **Supabase**: create a project in an EU region (e.g. Frankfurt).
2. **SQL editor**: paste and run `supabase/schema.sql`. It seeds the 3 visit slots (19:45–20:15, 20:20–21:00, 21:05–22:50; capacity 50 each, editable in admin).
3. **Admin user**: Authentication → Users → add user (email + password). Then in the SQL editor:
   `insert into public.admins (user_id) select id from auth.users where email = 'you@company.com';`
   In Authentication settings, disable public sign-ups.
4. **Config**: copy `js/config.example.js` to `js/config.js` and fill `SUPABASE_URL`, `SUPABASE_ANON_KEY` (the anon/publishable key, never the service key) and `APP_URL` (the final URL of `index.html`). `DEMO` must be `false`.
5. **Deploy** the folder to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages).
6. **Admin** (`/admin.html`): sign in, import employees via CSV (`name,email,role,linkedin`), export "personal links", send them with a mail merge.

## Timeline in the control room
1. Run the SQL files in this order: `schema.sql`, `migration-checkin.sql`, `migration-automatch.sql`, `migration-groups.sql`, `migration-powertwin.sql`. (If you already ran the first four, run only `migration-powertwin.sql`.) For the automatic matching, enable the **pg_cron** extension first (Database > Extensions), then run `migration-automatch.sql` (run it again if pg_cron was off the first time).
2. Both forms open (default). Employees fill in.
3. **Energy Twin is automatic.** A job runs every minute. From 100 completed forms it pairs everybody (one Energy Twin each, a trio if the number is odd) and refreshes at 150, 200, ... Start and step are editable in the admin page, as is an on/off switch and "Run matching now".
4. While "Show Energy Twin" is off, every refresh re-pairs everybody from scratch. Turn it on when you want employees to see their match. From then on the pairs are fixed, and people who complete the form later are paired with each other.
5. Visit slots: when everyone has chosen, press **Preview assignment** then **Save this assignment**, then turn on "Show Be-One time slot". Export the CSV with the empty `group` column.

Matching score = shared interests per corner (Fleet, Media, goals, recharge, motivators) (weights: goals 30%, fleet 22%, media, recharge and motivators 16% each; no sliders); mentor/mentee goals complement each other. The matching runs inside the database (`ep_run_matching`) and gives the same result as `js/shared.js`; change the weights in both places. If pg_cron is not available, keep the admin page open: it triggers the same job once a minute. Visit slots: random order, each person gets the highest-ranked slot with room left; people who did not choose get the emptiest slot.

## Be-One groups and the Be-One scan
- The admin page (control room) opens on **Home**, a checklist of 7 steps with progress bars. Tabs: Home, People, Energy Twin, Time slots (before the event); Door, Be-One groups (on the night); Downloads (anytime). Each tab starts with a short explanation, and every export on **Downloads** lists what it contains, what to use it for and its columns.
- Groups are filled in by hand: export "Visit slots + group column (CSV)", fill in the `group` column, and import it in the Be-One groups tab (any CSV with `email` and `group` works). New group names are created automatically.
- When the time slots are published, the Be-One tab in the employee app shows a second QR code (`...#b=CODE`) and the person's group. The door scanner only accepts the ticket QR, the Be-One scanner only the Be-One QR.
- In the Be-One groups tab, choose "Arrival at Be-One" or "Back from Be-One" and scan. The group board shows per group: waiting, at Be-One, partly back or returned, with counts and times. "All arrived" / "All back" / "Reset" are shortcuts per group; "Returned" appears when every member is scanned back.
- The board refreshes every 15 seconds, so several admins can scan on different phones.

## QR ticket and door check-in
- Every employee sees a QR code ("Your ticket") on the home screen of their personal link. It contains their personal link.
- Run `supabase/migration-checkin.sql` once in the Supabase SQL editor (creates the `checkins` table, admin-only).
- At the door, open `admin.html` on a phone or laptop, press **Start camera** in "Door check-in" and scan. Green = welcome, amber = already checked in, red = unknown code. Undo is available. Without a QR: search by name and check in manually.
- Exports use semicolons (opens correctly in Belgian/Dutch Excel). The visit export has an empty `group` column to fill in by hand.
- Camera needs HTTPS (Netlify is). Exports: attendance CSV and a printable sheet with all QR codes.
- The QR equals the personal link, so a photo of someone's QR gives the same access as their link.
- Third-party libraries in `js/vendor/`: jsQR (Apache-2.0) and qrcode-generator (MIT).

## Security and privacy
- No table is readable by the public key. Employees only call 3 functions (`app_state`, `save_profile`, `save_visit_prefs`), each limited to the owner of the token. Admin uses Supabase Auth + the `admins` table.
- The code/link is a secret: anyone with it can act as that employee. Tell people not to forward it. Tokens are random (12 chars); rotate one with `update employees set token = new_token() where email = '...';`.
- The code is removed from the address bar after opening and the page sends no referrer.
- Answers are personal data: inform employees, ask consent for sharing their name/role/LinkedIn with their match, keep Supabase in the EU, and delete the data after the event (`truncate` the tables or delete the project).
- Not tested here: the admin page against a real Supabase project, and a deployment. Do a dry run with 3 test employees first.

## Test checklist
Open a personal link, complete form, reopen (answers kept), rank visits, run both previews in admin, save, publish, check an employee sees only their own match, then wipe test data.

## Energy Twin, Be-One order, Dutch only
- The form is called **Energy Twin** and has no sliders. Run `supabase/migration-powertwin.sql` once (new weights, and employees must save their Be-One time before the Energy Twin form, while the Be-One time form is open).
- There is no Be-One QR code any more. The Be-One visits are tracked on the admin **Be-One groups** board (All arrived / All back). The ticket QR for the door stays.
- The employee app is Dutch only (no language buttons). All texts are in `js/i18n.js`, `js/shared.js` (questions and answer options) and `js/content.js` (programme and corners).

## Programme, corners and floor plan
In the admin page (Home, "Event information") there is a switch **Show programme, corners and floor plan**. While it is off, employees see "coming soon" cards and locked tabs. When it is on, the Programme and Corners tabs open. The content lives in `js/content.js` (NL and EN): edit the programme items (start and end time, 24h; set `date` to the event date as YYYY-MM-DD so "now" is exact; do not list the Be-One rounds, each employee automatically gets only their own visit from their assigned slot once "Show Be-One time" is on). The programme is live: it highlights what is happening now and what is next, using the phone's clock, and refreshes every 30 seconds. Also edit the one-line corner descriptions and, for the floor plan, put your image in the repo and set `floorplanImage` (for example `img/floorplan.png`). Without an image a simple schematic is shown. No SQL change is needed.

## Energy Twin message (e-mail through Resend)
The match is called **Energy Twin**. When a twin is found, the card shows a "Stuur je Energy Twin een bericht" button. The employee can add a short note; the twin then gets an e-mail from the marketing address, sent through Resend, to the twin's own e-mail address (the one in the employee list). One person can send at most 3 messages to the same twin, and only to their own twin.

1. Run `supabase/migration-twinmail.sql` in the SQL editor (it also adds `first_name`).
2. In Resend, verify the domain of the marketing address and create an API key.
3. Deploy the function: `supabase functions deploy twin-message --no-verify-jwt` (or paste `supabase/functions/twin-message/index.ts` in Dashboard > Edge Functions and turn Verify JWT off).
4. In Dashboard > Edge Functions > Secrets add `RESEND_API_KEY` (the key, starts with `re_`) and `MAIL_FROM` (for example `Be-One <marketing@yourdomain.be>`). The key never goes in the app, the repo or a chat.

## Push notifications (reminders and "time to go to Be-One")
Employees can turn on notifications on the home screen of the app. The admin sends them from **Notifications** (everyone, one group or one time slot) and with the **Notify** button on each row of **Be-One groups**.

1. Run `supabase/migration-push.sql` in the SQL editor.
2. Create a key pair once, on any computer with Node: `npx web-push generate-vapid-keys`. Put the **public** key in `js/config.js` as `VAPID_PUBLIC_KEY`. The **private** key goes only in Supabase secrets, never in the app, the repo or a chat.
3. In Dashboard > Edge Functions > Secrets add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (for example `mailto:marcomhq@unitedconsulting.be`).
4. Deploy the function with Verify JWT **on**: `supabase functions deploy push-send`.
5. Upload the new files `sw.js` (in the root next to `index.html`) with the rest of the site.

Notes: on iPhone, notifications only work after the app is added to the home screen (iOS 16.4 or newer) and notifications are turned on from that icon. Test this on a real iPhone and a real Android phone before the event. Delivery is best effort, so send important news by email as well.
