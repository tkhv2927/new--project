# VIT Desk: plan for discussion (23 December 2026)

Nothing in this plan is built yet, except what "Today" lists.

## Today

Version 0.1 has a Today screen, leave planner, FAT target, deadlines and VTOP sync.
It is plain JavaScript and Node, with data saved in one browser. **VTOP sync is untested against the real site.**

## 1. Real-time goals

A goal shows its progress and what to do next. It updates as soon as you log something or sync.

| Goal | Example | Progress comes from |
| --- | --- | --- |
| Attendance | Keep every course above 80% | VTOP sync |
| Marks | Reach an A in DSA | VTOP marks |
| CGPA | Finish at 8.5 | VTOP grade history (new) |
| Study time | 2 hours a day | A timer in the app |
| Tasks and habits | Submit everything 1 day early | Your deadline list |

VTOP asks for a captcha at sign-in, so VTOP numbers change only when you sync. Timers, tasks and goals update instantly.

## 2. MS Teams assignments

The official route is Microsoft Graph. Reading your own assignments there needs
`EduAssignments.ReadBasic`, which is marked **admin consent required**
([Microsoft reference](https://learn.microsoft.com/en-us/graph/permissions-reference)).
So VIT's IT admin would have to approve your app.

| Route | How it works | Catch |
| --- | --- | --- |
| A. Calendar link | Publish your Outlook calendar and the app reads the link | Works only if VIT allows publishing and the faculty adds assignments to calendars. Updates can lag |
| B. Browser extension | You open Teams yourself; it copies the assignments you see to the app | Laptop only, breaks if Teams changes, check VIT's IT rules |
| C. Paste or quick add | Paste the faculty's message, then confirm title and date | Manual, but always works, including chat messages |
| D. Official API | Ask VIT IT to approve the app | Cleanest, but approval may not come |

Recommended order: **C first, then A if your account allows it, otherwise B.**
[TeamsPulse](https://github.com/Sa-Alfy/teampulse) is an existing project that automates a student's Teams browser session.
Some tools reuse the Teams app's own sign-in token; I do not recommend that for a university account.

### Please check these (it decides the route)

1. In Teams, do your faculty use the **Assignments** tab, or post in channel chat?
2. Does an assignment's due date appear in your **Outlook calendar**?
3. In Outlook on the web, under Settings → Calendar → Shared calendars, is **Publish a calendar** there?

Treat a published calendar link like a password: anyone who has it can read the calendar.

## 3. Proposed stack

| Part | Now | Proposed | Why |
| --- | --- | --- | --- |
| Language | JavaScript | TypeScript | Catches mistakes as the app grows |
| Screens | Hand-written | React + Vite, installable (PWA) | Easier to add many screens |
| Server | Node `http` | Hono | Small, and runs on several hosts |
| Data | Browser only | Supabase (Postgres, login, live updates) | Phone and laptop show the same data |
| Reminders | None | Web push | Alerts with the app closed |
| Teams | None | Calendar reader or Chrome extension | Depends on the checks above |
| Tests | `node --test` | Vitest + Playwright | Check logic and screens |

- Supabase's free plan [pauses a project with too little activity over a week](https://supabase.com/docs/guides/platform/free-project-pausing).
- Where to host the server is open. It must be able to reach VTOP, which needs a test.
- Simpler alternative: keep one server on your laptop with SQLite. No cloud, but the phone works only while the laptop is on.

## 4. Workflow

```
VTOP (you type the captcha) ──┐
Teams (calendar / extension) ─┼─► server ─► database ─► phone and laptop
Quick add (you) ──────────────┘                 │
                                                └─► reminders
```

A normal day: a morning summary, classes and skip advice, add anything a faculty announced, run a study timer,
and get a reminder the evening before a deadline.

How we build each step: agree the feature → build it on this branch → test with sample data →
you try it with your account → fix → next.

## 5. Other features to choose from

| Feature | What it does | Size |
| --- | --- | --- |
| VTOP digital assignments | Adds VTOP's own assignment due dates to the list | Medium |
| Morning summary | Today's classes, what is due, goals at risk | Small |
| Priority list | Orders work by due date and marks weight | Small |
| Study timer | Time per course, feeds the study goal | Small |
| Exam planner | Splits days before FAT by credits and weak marks | Medium |
| CGPA what-if | See how expected grades change your CGPA | Medium |
| Class notes | Notes and links kept under each course | Medium |
| Calendar export | Classes and exams in your phone calendar | Small |

## 6. Order of work

| Phase | Work | Done when |
| --- | --- | --- |
| 0 | Test VTOP sync on your account; do the Teams checks | Your real data shows correctly |
| 1 | Move to the new stack, keeping current features | Phone and laptop show the same data |
| 2 | Goals and study timer | Progress updates live |
| 3 | Assignments: quick add, VTOP, then Teams | One list holds all due work |
| 4 | Reminders and morning summary | A reminder reaches your phone |
| 5 | Extras you pick | You use them |
