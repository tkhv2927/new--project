import test from "node:test";
import assert from "node:assert/strict";
import { canMiss, mustAttend, dayInfo, classesOn, planLeave, markTarget, examKey, deadlines } from "../public/logic.js";

test("attendance margins sit exactly on the threshold", () => {
  assert.equal(canMiss(36, 40, 75), 8);
  assert.equal(canMiss(30, 40, 75), 0);
  assert.equal(mustAttend(30, 40, 75), 0);
  assert.equal(mustAttend(27, 40, 75), 12);
  assert.equal(canMiss(0, 0, 75), 0);
});

const timetable = [{ key: "X(T)", slots: ["A1", "TA1"] }, { key: "Y(L)", lab: true, slots: ["L31", "L32"] }];
// 2027-01-04 is a Monday.
const calendar = {
  "2027-01-04": { classes: true, order: null, note: "Instructional Day" },
  "2027-01-05": { classes: false, order: null, note: "Holiday" },
  "2027-01-09": { classes: true, order: "MON", note: "Instructional Day (Monday Day Order)" },
};

test("calendar handles holidays and day orders", () => {
  assert.equal(dayInfo(calendar, "2027-01-05").day, null);
  assert.equal(dayInfo(calendar, "2027-01-09").day, "MON");
  assert.equal(dayInfo(calendar, "2027-02-01").estimated, true);
});

test("lab periods merge but still count as two", () => {
  const lab = classesOn(timetable, calendar, "2027-01-04").find((c) => c.course.key === "Y(L)");
  assert.equal(lab.units, 2);
  assert.equal(lab.start, 14 * 60);
});

test("leave planner counts only class days", () => {
  const attendance = [{ key: "X(T)", attended: 30, total: 40 }, { key: "Y(L)", attended: 20, total: 20 }];
  const plan = planLeave({ timetable, attendance, calendar }, "2027-01-04", "2027-01-09", 75);
  assert.equal(plan.classDays, 2);
  assert.deepEqual(plan.courses.map((c) => [c.key, c.missed]), [["X(T)", 2], ["Y(L)", 4]]);
});

test("FAT target", () => {
  const scored = [{ weight: 60, weighted: 48 }];
  assert.equal(markTarget(scored, 80).needed, 80);
  assert.equal(markTarget(scored, 40).status, "secured");
  assert.equal(markTarget(scored, 90).status, "out");
});

test("deadlines sort exams and tasks, dropping past exams", () => {
  assert.equal(examKey("5-Jan-2027"), "2027-01-05");
  const list = deadlines([{ date: "05-Jan-2027", title: "new" }, { date: "05-Jan-2020", title: "old" }], [{ date: "2026-12-30", title: "task" }], "2026-12-23");
  assert.deepEqual(list.map((d) => d.kind), ["task", "exam"]);
});
