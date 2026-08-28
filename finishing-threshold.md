# Finishing Threshold

Everything left to build, in the order I'd build it. Written so you can
work through it without me — each item says what to do, why it matters,
and what "done" looks like.

Current state: nine pages, 8,316 threshold rows, 380 exam dates, 173
paper links, auth and RLS working, deployed to Vercel.

---

# Part 1 — Before anyone else uses it

These aren't features. They're the difference between a demo and
something you can hand to a stranger. Do all of them before marketing
sends a single person.

## 1.1 Password reset

**Right now a student who forgets their password has no way back in.**
No route, no link, nothing. They make a second account or leave.

Supabase does the hard part. Add to `src/lib/supabase.js`:

```js
export async function requestPasswordReset(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset`,
  })
  if (error) throw error
}

export async function updatePassword(password) {
  const { error } = await sb.auth.updateUser({ password })
  if (error) throw error
}
```

Then two bits of UI:

- A "Forgot password?" link on the sign-in form that takes an email and
  calls `requestPasswordReset`. Show the same confirmation whether or not
  the address exists — telling someone "no account with that email" lets
  a stranger check who has an account.
- A `/reset` page. Supabase puts the user in a temporary authenticated
  session when they click the emailed link, so the page just needs a new
  password field calling `updatePassword`, then redirect to `/predictor`.

**Done when:** you can lock yourself out of a test account and get back
in without touching the database.

## 1.2 Email confirmation back on

You turned it off to test signup. Turn it on before launch:
Supabase → Authentication → Providers → Email → Confirm email.

Without it anyone can sign up as anyone else's address. Also check the
email template says Threshold rather than Supabase's default.

## 1.3 Terms and privacy

You collect email addresses and exam marks from people who may be under
18. You need a page saying what you hold and why, even a short one.

Cover: what's stored (email, marks, chosen papers, zone), that it isn't
sold or shared, that RLS means other users can't see it, how to delete
an account, and who to contact. Add a route at `/privacy` and link it in
the footer.

**Also add an account deletion path.** "Email me and I'll delete it" is
acceptable at your scale, but it has to be written down somewhere.

## 1.4 Error boundaries

Any thrown error in a React page currently blanks the whole app. One bad
API response and a student sees white.

Wrap the routes in an error boundary that shows something human and a
reload button. React has no hook version, so this is the one class
component you need:

```jsx
import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page">
        <header className="masthead">
          <h1>Something broke</h1>
          <p className="lede">
            That's on us, not you. Reload and it'll probably work.
          </p>
        </header>
        <button className="btn btn--auto" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}
```

Wrap `<Routes>` in it.

## 1.5 Loading states that don't lie

Several pages show "Loading…" then jump straight to content. If Supabase
is slow or down, they show "Loading…" forever.

Add a timeout: after ~10 seconds, switch to "Taking longer than it
should. Check your connection or reload." A student on patchy mobile data
in Karachi will hit this, and a spinner that never resolves reads as a
broken site.

## 1.6 Mobile check

Your users are overwhelmingly on phones. Open every page at 380px wide
in Chrome devtools and fix what breaks. Known suspects:

- The `.thresholds` tables scroll horizontally — check the sticky first
  column actually sticks.
- `.stats` is a 2-column grid on mobile; four stats become two rows.
  Fine, but check the big numbers don't overflow their cards.
- The nav chips will wrap to two lines with seven links. Consider a
  hamburger below 700px, or drop "A*" into the predictor page.
- `.day__when` in the timetable has a mobile rule already — verify it.

---

# Part 2 — The features that make it worth returning to

## 2.1 Topic content (highest value thing left)

**This is the feature students would open weekly, and it's 90% written
already.** You have `topics`, `topic_components`, `attempt_topic_losses`,
`my_topic_losses`, and a working UI. What you don't have is content:
9 topics covering one paper out of ~30.

The payoff is a sentence no other site can produce:

> You've lost 23 marks across 6 papers. 14 of them are in Vectors and
> Integration.

That's a revision plan derived from the student's own data.

**What to write.** For each paper you cover, the syllabus sections it
examines. Cambridge's syllabus PDF lists these; the numbering is already
the right granularity — 1.1 Quadratics, 1.2 Functions.

Start with what you know: 9709 (P3, P4, P5), 9702, 9700. Then 9701 and
9093.

```sql
insert into topics (syllabus_code, name, syllabus_ref) values
  ('9702', 'Physical quantities and units', '1'),
  ('9702', 'Kinematics', '2'),
  ('9702', 'Dynamics', '3');
  -- ... etc

-- then map to papers
insert into topic_components (topic_id, paper_number, syllabus_code)
select id, 1, syllabus_code from topics
where syllabus_code = '9702' and syllabus_ref in ('1','2','3');
```

**A wrinkle worth handling:** 9709 Paper 2 examines a subset of Paper 3's
content, so P2 topics should be a subset of the 3.x list rather than a
separate 2.x set. Check the syllabus before mapping.

**Done when:** every paper a student can select has a topic list, and
logging an attempt offers a sensible breakdown.

## 2.2 The topic insight panel

Once content exists, the data deserves better than a table. On the
predictor page, add a panel that reads the `my_topic_losses` view and
says the thing out loud:

- Total marks dropped across all attempts
- The top two or three topics by marks lost
- What share of total loss those represent

Rules that keep it honest:

- Needs at least 3 attempts with topic data before it says anything.
  Two papers isn't a pattern.
- Say "across 6 papers" not "you're weak at vectors". The data supports
  the first, not the second.
- If losses are spread evenly, say so: "No clear pattern — your marks
  are coming off across the whole paper." That's a real finding and more
  useful than manufacturing a top topic.

## 2.3 Examiner report distillation

Cambridge's examiner reports say the same things every session:
candidates confuse these two terms, lose marks by not showing working,
misread this command word. Nobody reads 40 pages to find that out.

Reading them and writing your own checklist per paper is original work,
legally clean, and genuinely absent from every other site.

Schema:

```sql
create table examiner_notes (
  id serial primary key,
  syllabus_code text not null,
  paper_number smallint not null,
  topic_id bigint references topics(id),   -- nullable
  note text not null,
  source_session text                       -- 'M/J 2024'
);

alter table examiner_notes enable row level security;
create policy "examiner_notes readable by all"
  on examiner_notes for select using (true);
```

Surface them two ways: a list on the paper's page, and — better — filtered
to the topics a student is actually losing marks in.

## 2.4 Command words

What "state" vs "justify" vs "comment on" vs "show that" actually pays.
Cambridge publishes definitions; what students need is worked examples of
each and what a full-mark answer looks like.

Small table, big usefulness, and it's writing rather than code.

---

# Part 3 — Product gaps

## 3.1 The activation problem

**This is the biggest product issue and it isn't a missing feature.**

The predictor needs four timed attempts before it says anything useful.
Most visitors will never get there. The gap between "I looked at a
boundary once" and "I log every mock here" is what determines whether
Threshold has users or visitors.

Things that would help, roughly in order of expected effect:

- **Show value at one attempt, not four.** Right now under four attempts
  the forecast is suppressed entirely. Instead show what that single
  mark earned in each past session — real, honest, useful, and available
  immediately. Save the "average and spread" language for four-plus.
- **Make logging take ten seconds.** Currently: pick paper, pick session,
  type mark, optionally itemise topics, save. Consider a one-field quick
  entry that guesses the session from the most recent unlogged one.
- **Give them a reason to come back.** The timetable countdown does this
  naturally. So would an email when a new session's thresholds land.
- **Landing page should show the product working**, not describe it. The
  hero ladder does this; consider letting a signed-out visitor type a
  mark and see the answer before any account exists.

## 3.2 Merge /subjects into the Welcome picker

You now have two subject pickers. `/subjects` is the old single-dropdown
one; the Welcome step-1 picker shows all subjects at once with variant
warnings and is strictly better.

Replace `Subjects.jsx`'s body with the Welcome picker's, keep the route,
delete the duplication. Twenty minutes.

## 3.3 Cross-subject variant validation

Your variant check runs per subject: it catches 9709/11 with 9709/32,
but not 9709/12 with 9701/13. That second case is what bit you in
testing — and it silently breaks both the A* view and the timetable.

The centre's region fixes the variant across every subject, so extend
`checkSelection` to compare the variant digit across the whole selection,
not within each syllabus.

```js
export function checkSelectionGlobal(codesBySyllabus) {
  const all = Object.values(codesBySyllabus).flat()
  const variants = variantsIn(all)
  if (variants.length > 1) {
    return [`Your papers use variants ${variants.join(', ')}. ` +
            `Your centre's region sets one variant for everything you sit.`]
  }
  return []
}
```

## 3.4 Fix coverage_report()

The scraper's `coverage_report()` undercounts and drops a group — it
printed `9702 A: 153` against an actual 504, and omitted AS entirely.
Diagnostic only, but a report that lies is worse than none, and you'll
rely on it when you next re-scrape.

## 3.5 Encoding in extract.py

The timetable dump showed `01/03/2026û30/04/2026` — an en-dash decoded
as cp1252. Harmless there, but it'll mangle anything with a proper dash
in a name. Force UTF-8 when reading extracted text.

---

# Part 4 — Books

The simplest of the three arms and genuinely useful. Mostly forms.

## 4.1 Schema

```sql
create table book_requests (
  id serial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  syllabus_code text,
  title text not null,
  city text not null,
  note text,
  status text not null default 'open'
    check (status in ('open','matched','sent','closed')),
  created_at timestamptz default now()
);

create table book_offers (
  id serial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  syllabus_code text,
  title text not null,
  condition text check (condition in ('new','good','worn')),
  city text not null,
  status text not null default 'available'
    check (status in ('available','reserved','sent')),
  created_at timestamptz default now()
);

alter table book_requests enable row level security;
alter table book_offers enable row level security;

-- Students see their own requests; offers are public so people can
-- browse what's available.
create policy "own requests" on book_requests
  for all using (auth.uid() = user_id);
create policy "offers readable by all" on book_offers
  for select using (true);
create policy "own offers" on book_offers
  for insert with check (auth.uid() = user_id);
```

## 4.2 Pages

- `/books` — browse available offers, filter by syllabus and city
- `/books/request` — form: which book, which city, optional note
- `/books/offer` — form: what you have, condition, city
- An admin view for you: open requests, available offers, mark as matched

**Don't build automatic matching.** At your volume you'll match them by
hand in five minutes a week, and a matching algorithm for twelve books is
wasted work.

**Privacy:** never expose email addresses between users. You broker the
introduction. That's one more step for you and removes an entire class of
problem.

---

# Part 5 — Tutoring

The most work and the most care. Build the safeguards with it, not after.

## 5.1 What has to exist before a single tutor is live

**Vetting.** Real name, school or university, subjects and grades they
achieved, one reference contact. You verify before they appear to
students. This is what lets you answer a parent who asks who is teaching
their daughter.

**Visible channels.** Sessions happen somewhere a third party could see
— a group call, a logged chat, a school room. Not private DMs. This
protects the tutor as much as the student, and both should be told that
plainly.

**A reporting route.** One button, one email address, that a student can
use if something feels wrong. Answered by you, same day.

None of this is heavy. All of it is much harder to add after something
has gone wrong.

## 5.2 Schema

```sql
create table tutors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  institution text,
  subjects text[] not null,
  bio text,
  status text not null default 'pending'
    check (status in ('pending','approved','paused','removed')),
  approved_at timestamptz,
  created_at timestamptz default now()
);

create table tutor_requests (
  id serial primary key,
  student_id uuid references auth.users(id) on delete cascade,
  syllabus_code text not null,
  topic_id bigint references topics(id),
  note text,
  tutor_id uuid references tutors(user_id),
  status text not null default 'open'
    check (status in ('open','matched','done','cancelled')),
  created_at timestamptz default now()
);

alter table tutors enable row level security;
alter table tutor_requests enable row level security;

-- Only approved tutors are visible to students.
create policy "approved tutors visible" on tutors
  for select using (status = 'approved');
create policy "own tutor row" on tutors
  for all using (auth.uid() = user_id);
create policy "own requests" on tutor_requests
  for all using (auth.uid() = student_id or auth.uid() = tutor_id);
```

Note `status` defaults to `pending` and the read policy only shows
`approved`. A tutor who signs up is invisible until you approve them.
That's the vetting step enforced by the database rather than by
remembering.

## 5.3 The nice version of this feature

Threshold knows which topics a student is losing marks in. So the request
form can pre-fill: "You've dropped 14 marks in Vectors — ask for help
with that?" And tutors can be matched on topic, not just subject.

That's the version worth building, and it only works because you have the
topic data. Which is another argument for Part 2.1 first.

---

# Part 6 — Ship

## 6.1 Deploy checklist

- Both repos pushed, Vercel building from `main`
- Env vars set in Vercel (publishable key, never the secret)
- Email confirmation on
- Custom domain if you want one (~Rs 3,500/year, optional)
- Test the whole flow on a phone, on mobile data, signed out then signed
  up fresh

## 6.2 First users

Ten people, not a thousand. Watch where they get stuck. The activation
problem in 3.1 is the thing to measure: how many log a second attempt.

## 6.3 What to say about it

The frame that makes Threshold cohere isn't "grade boundary lookup". It's
that **most Cambridge candidates prepare without anyone who can tell them
where they stand.** Students in well-resourced schools get that from
staff. Everyone else guesses.

Every feature is that gap: boundaries are what schools have and you
don't; the predictor is the honest read a good teacher gives; the A* view
answers what nobody will; the timetable is admin a school does for you;
books and tutoring are the same gap offline.

It also explains the product's character. The predictor says "not enough
data yet" under four attempts. A good teacher says "I don't know yet"
too. That's not a limitation to apologise for — it's the reason to trust
the number when it does appear.

---

# Ordered summary

| # | Item | Effort |
|---|---|---|
| 1 | Password reset | half day |
| 2 | Email confirmation on | 10 min |
| 3 | Terms and privacy page | 2 hours |
| 4 | Error boundary | 1 hour |
| 5 | Mobile pass at 380px | half day |
| 6 | Topic content for all papers | writing |
| 7 | Topic insight panel | half day |
| 8 | Merge /subjects into Welcome picker | 20 min |
| 9 | Cross-subject variant check | 1 hour |
| 10 | Activation fixes (3.1) | 1 day |
| 11 | Examiner notes | writing + half day |
| 12 | Books | 1–2 days |
| 13 | Tutoring with vetting | 3+ days |

**Items 1–5 before anyone else uses it. 6–10 are what make it good.
11–13 are the expansion.**

One honest note on sequencing: you have UCAS in January. Items 1–10
finish the sharp version of Threshold and are all code, which stops when
you stop. Books and tutoring are ongoing operational commitments that
don't pause when you need to write essays. Worth starting those small —
one school, a handful of books — rather than launching both arms at
once.
