// Made-up sample data, dated relative to today so every screen has something to show.
import { addDays, fromKey } from "./logic.js";

export function demoData(today) {
  const course = (code, title, slots, venue, lab = false) => ({ key: `${code}(${lab ? "L" : "T"})`, code, title, lab, slots, venue, faculty: "Sample Faculty", credits: lab ? 1 : 3 });
  const timetable = [
    course("BCSE202L", "Data Structures and Algorithms", ["A1", "TA1"], "AB1-401"),
    course("BCSE202P", "Data Structures Lab", ["L31", "L32", "L45", "L46"], "AB3-210", true),
    course("BMAT201L", "Complex Variables", ["B1", "TB1"], "AB2-105"),
    course("BECE204L", "Microprocessors", ["C1", "TC1"], "AB1-302"),
    course("BCSE203E", "Web Programming", ["D1", "TD1"], "AB3-508"),
    course("BHUM101N", "Ethics and Values", ["E1", "TE1"], "MG-201"),
  ];
  const counts = [[34, 40], [20, 22], [27, 36], [29, 33], [31, 41], [18, 19]];
  const attendance = timetable.map((c, i) => ({ key: c.key, code: c.code, title: c.title, attended: counts[i][0], total: counts[i][1] }));
  const mark = (title, maxMark, weight, scored) => ({ title, maxMark, weight, scored, weighted: (scored / maxMark) * weight });
  const marks = [timetable[0], timetable[2], timetable[3]].map((c, i) => ({
    key: c.key, code: c.code, title: c.title, type: "Theory Only",
    assessments: [mark("CAT 1", 50, 15, [38, 29, 44][i]), mark("CAT 2", 50, 15, [41, 33, 40][i]), mark("Digital Assignment", 10, 10, [9, 8, 10][i]), mark("Quiz", 10, 10, [7, 6, 9][i])],
  }));
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const exams = timetable.filter((c) => !c.lab).map((c, i) => {
    const d = fromKey(addDays(today, 12 + i * 2));
    return { type: "FAT", code: c.code, title: c.title, date: `${d.getDate()}-${months[d.getMonth()]}-${d.getFullYear()}`, time: "09:30 AM - 12:30 PM", venue: "AB1-601", seat: "" };
  });
  const tasks = [
    { id: "demo-1", title: "Submit DSA digital assignment", date: addDays(today, 2), done: false },
    { id: "demo-2", title: "Record book for lab", date: addDays(today, 6), done: false },
  ];
  return { data: { demo: true, syncedAt: new Date().toISOString(), timetable, attendance, marks, exams, calendar: {} }, tasks };
}
