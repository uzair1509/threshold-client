# Install commands

Run each block on its own. Every block is independent — if one fails,
the others still work.

All blocks assume you start with:

```powershell
cd C:\projects\threshold-client
```

---

## Block 0 — safety net

Commit before you start, so `git checkout .` undoes everything if a
block goes wrong.

```powershell
cd C:\projects\threshold-client
git add .
git commit -m "before batch install"
```

---

## Block 1 — files to replace

Download all of these first, then run the block once. Every one is a
full replacement, not an append.

```powershell
cd C:\projects\threshold-client
Move-Item C:\Users\uzzaa\Downloads\supabase.js    src\lib\     -Force
Move-Item C:\Users\uzzaa\Downloads\combinations.js src\lib\    -Force
Move-Item C:\Users\uzzaa\Downloads\Auth.jsx       src\pages\   -Force
Move-Item C:\Users\uzzaa\Downloads\Subjects.jsx   src\pages\   -Force
Move-Item C:\Users\uzzaa\Downloads\App.jsx        src\         -Force
```

## Block 2 — new files

```powershell
cd C:\projects\threshold-client
Move-Item C:\Users\uzzaa\Downloads\Reset.jsx         src\pages\      -Force
Move-Item C:\Users\uzzaa\Downloads\Privacy.jsx       src\pages\      -Force
Move-Item C:\Users\uzzaa\Downloads\ErrorBoundary.jsx src\components\ -Force
```

## Block 3 — CSS append

Appends, does not replace.

```powershell
cd C:\projects\threshold-client
Get-Content C:\Users\uzzaa\Downloads\styles-final-append.css | Add-Content -Encoding UTF8 src\styles.css
```

## Block 4 — verify it all landed

```powershell
cd C:\projects\threshold-client
type src\App.jsx        | Select-String "Reset|Privacy|ErrorBoundary|Subjects<"
type src\lib\supabase.js | Select-String "requestPasswordReset|deleteMyAccount"
type src\lib\combinations.js | Select-String "checkSelectionGlobal"
type src\styles.css     | Select-String "nav__toggle"
```

Five lines from the first, two from the second, one each from the last
two. Anything missing means that file did not move.

---

## Block 5 — your own data fix

Your selection has 9701/13 sitting with four variant-2 papers, which is
not a real timetable. After Block 1 the Subjects page will warn you
about this. Change it there, or in SQL:

```sql
update user_components
set component_id = (
  select id from components
  where syllabus_code = '9701' and component_code = '12'
)
where component_id = (
  select id from components
  where syllabus_code = '9701' and component_code = '13'
);
```

---

## Block 6 — Supabase settings

Not PowerShell. In the dashboard:

1. **Authentication → Providers → Email → Confirm email: ON.**
   You turned this off to test signup. Leave it off and anyone can sign
   up as anyone else's address.

2. **Authentication → URL Configuration → Redirect URLs.**
   Add both, or password reset silently fails in production:
   ```
   http://localhost:5173/reset
   https://<your-vercel-domain>/reset
   ```

3. **Authentication → Email Templates.**
   The default reset email says Supabase. Change it to say Threshold.

---

## Block 7 — SQL

Open `sql/migrations.sql` and run blocks 1 and 2 now. Blocks 3-5 are for
features you have not built yet — run them when you get there.

Block 1 creates `delete_my_account()`, which the privacy page calls.
Without it the delete button errors.

---

## Block 8 — test before committing

```powershell
cd C:\projects\threshold-client
npm run dev
```

Then, in the browser:

- `/privacy` loads, and the delete button appears only when signed in
- Sign out, `/auth`, click "Forgot your password?", send yourself a link
- The emailed link opens `/reset` and lets you set a new password
- Sign in with the new password
- `/subjects` shows all five subjects at once and warns about 9701/13
- Nav says **Subjects**, not My papers

Do not skip the reset test. It touches Supabase config, not just code,
and it is the one thing here that can look fine locally and fail in
production.

---

## Block 9 — commit and deploy

```powershell
cd C:\projects\threshold-client
git add .
git commit -m "Password reset, privacy page, error boundary, merged subject picker"
git push
```

```powershell
cd C:\projects\threshold-scraper
git add .
git commit -m "Timetable collector, parser and loader"
git push
```

The scraper has three uncommitted files from the timetable work.

---

## Block 10 — mobile pass

Not a command, but the last thing before real users. Chrome devtools,
device toolbar, 380px wide. Walk every page. Known suspects:

- Seven nav chips will wrap. Block 3's CSS adds a menu below 700px.
- The threshold tables scroll sideways — check the sticky first column
  actually sticks while you scroll.
- Stat cards: four big numbers in a 2-column grid. Check nothing
  overflows.
