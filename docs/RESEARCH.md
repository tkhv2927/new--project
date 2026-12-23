# Research: a personal VIT student app like UniCC

Researched 23 December 2026 from public READMEs, source files and issue lists. No app was run or tested.

## What UniCC is

An open-source (MIT) web dashboard over VTOP: <https://github.com/Arya4930/UniCC>

- **Built with:** Next.js, React and Tailwind, plus an Express backend with MongoDB and Backblaze B2 storage.
- **Academics:** attendance and predictor, timetable, calendar, OD hours, marks, grades, CGPA predictor, exam schedule.
- **Other:** Moodle and VITOL, mess menu, laundry, leave, file uploads, push notifications.
- **Campus:** the backend talks to `vtopcc.vit.ac.in`, which is **VIT Chennai only**.
- **Status:** an issue titled "Unicc not wroking" (#8, opened 17 Dec 2026) is open. I did not check the cause.

## If you are at VIT-AP

VIT-AP uses `vtop.vitap.ac.in`, so UniCC will not work there without rewriting the VTOP layer. Login also asks for an OTP.

| Project | What it offers | Licence |
| --- | --- | --- |
| [vitapmate](https://github.com/itsAster0/vitap-mate) | Android. Attendance calculator, OD, marks, GPA planner, outings, course files, mess menu, notifications, widget | MIT |
| [VITAP Student](https://github.com/Udhay-Adithya/vit_ap_student_app) | Android and iOS. Attendance, timetable, marks, exams, outings, assignments, payments | GPL-3.0 |
| [VTOP-VITAP-api](https://github.com/sathwikv2005/VTOP-VITAP-api) | Node API for login, timetable and attendance | Check before reuse |

These already cover the basics well. A personal app is worth building for the things you want to work differently.

## Feature ideas

| # | Feature | What it does | Effort | Needs |
| --- | --- | --- | --- | --- |
| 1 | **Today screen** | Next class, room, and "safe to skip / must attend" for each class today | Small | Timetable, attendance |
| 2 | **Leave planner** | Pick dates (trip home, festival) and see which courses drop below 75% | Medium | Timetable, calendar |
| 3 | **FAT target** | "You need X in the FAT for an A". Grade cut-offs are estimates under relative grading | Small | Marks |
| 4 | **One deadline list** | Assignments, CATs, FATs, fees and your own tasks, sorted by urgency | Medium | Manual entry or VTOP |
| 5 | **Exam study plan** | Splits the days before exams by credits and weak marks | Medium | Exams, marks |
| 6 | **Calendar export** | Classes and exams into your phone calendar (.ics) | Small | Timetable |
| 7 | **Trends** | Attendance and marks graphs across weeks and semesters | Small | Saved history |

Similar tools already do parts of 1, 2, 3 and 6. The aim is to combine them the way you use them, not to claim they are new.

**Suggested first version:** 1, 2, 3 and 4.

## How the data could get in

1. **Manual entry or file import (start here).** No VTOP password, and it works for any campus.
2. **VTOP sync (later).** Needs a small server, because a browser page cannot read VTOP directly. You enter the captcha and OTP. It can break when VTOP changes.

Do not send your VTOP password to a server run by someone else. The assistant's sandbox cannot reach VTOP, so sync would have to be tested on your own machine.
