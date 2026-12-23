// Pure calculations, shared by the UI and the tests.
import { SLOTS } from "./slots.js";

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const EPS = 1e-9;

export const toKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromKey = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (key, n) => {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
};

export const percent = (a, t) => (t ? (a / t) * 100 : 100);
export const canMiss = (a, t, target) => Math.max(0, Math.floor((a * 100) / target - t + EPS));
export const mustAttend = (a, t, target) => Math.max(0, Math.ceil((target * t - 100 * a) / (100 - target) - EPS));

/** Which weekday's timetable runs on a date, or null when there are no classes. */
export function dayInfo(calendar, key) {
  const weekday = DAYS[fromKey(key).getDay()];
  const entry = calendar?.[key];
  const month = key.slice(0, 7);
  const covered = calendar && Object.keys(calendar).some((k) => k.startsWith(month));
  if (covered) return { day: entry?.classes ? entry.order || weekday : null, note: entry?.note || "", estimated: false };
  // No calendar for this month: assume Monday to Friday.
  return { day: ["SAT", "SUN"].includes(weekday) ? null : weekday, note: "", estimated: true };
}

/** Classes on a date in time order. Back-to-back lab periods are merged; `units` counts periods. */
export function classesOn(timetable = [], calendar, key) {
  const { day } = dayInfo(calendar, key);
  const list = [];
  for (const course of timetable) {
    const periods = course.slots.map((s) => [s, SLOTS[day]?.[s]]).filter(([, t]) => t).sort((a, b) => a[1][0] - b[1][0]);
    let last;
    for (const [slot, [start, end]] of periods) {
      if (course.lab && last && start - last.end <= 10) {
        last.end = end;
        last.units++;
        last.slot += `+${slot}`;
      } else {
        last = { course, slot, start, end, units: 1 };
        list.push(last);
      }
    }
  }
  return list.sort((a, b) => a.start - b.start);
}

/** Effect on every course of missing all classes from `from` to `to` inclusive. */
export function planLeave({ timetable = [], attendance = [], calendar }, from, to, target) {
  const missed = new Map();
  let estimated = false;
  let classDays = 0;
  for (let key = from, i = 0; key <= to && i < 200; key = addDays(key, 1), i++) {
    const info = dayInfo(calendar, key);
    if (info.day && info.estimated) estimated = true;
    const classes = classesOn(timetable, calendar, key);
    if (classes.length) classDays++;
    for (const c of classes) missed.set(c.course.key, (missed.get(c.course.key) || 0) + c.units);
  }
  const courses = attendance.map((a) => {
    const m = missed.get(a.key) || 0;
    return { ...a, missed: m, before: percent(a.attended, a.total), after: percent(a.attended, a.total + m), recover: mustAttend(a.attended, a.total + m, target) };
  });
  return { courses: courses.sort((a, b) => a.after - b.after), classDays, estimated };
}

/** Percentage needed in the not-yet-graded weightage to reach `goal` marks out of 100. */
export function markTarget(assessments, goal) {
  const graded = assessments.reduce((s, a) => s + a.weight, 0);
  const earned = assessments.reduce((s, a) => s + a.weighted, 0);
  const remaining = Math.max(0, 100 - graded);
  const short = goal - earned;
  let status = "open";
  if (short <= EPS) status = "secured";
  else if (remaining <= EPS || short > remaining + EPS) status = "out";
  return { earned, graded, remaining, status, needed: status === "open" ? (short / remaining) * 100 : null };
}

const MONTH = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** VTOP exam dates look like 12-Jan-2027. */
export function examKey(text) {
  const m = String(text).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m || MONTH[m[2].toLowerCase()] === undefined) return "";
  return toKey(new Date(Number(m[3]), MONTH[m[2].toLowerCase()], Number(m[1])));
}

/** Tasks and upcoming exams in one list, soonest first. Unfinished tasks stay when overdue. */
export function deadlines(exams = [], tasks = [], today) {
  const items = [
    ...exams.map((e) => ({ kind: "exam", date: examKey(e.date), title: `${e.type} · ${e.title}`, detail: [e.code, e.time, e.venue, e.seat].filter((x) => x && x !== "-").join(" · ") })).filter((e) => e.date >= today),
    ...tasks.filter((t) => !t.done).map((t) => ({ kind: "task", date: t.date, title: t.title, id: t.id, detail: "" })),
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
