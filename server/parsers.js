// Turns VTOP's HTML into plain objects. One function per page, so a VTOP redesign
// only breaks the section it touches.
import * as cheerio from "cheerio";

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const cellsOf = ($, row) => $(row).children("td").toArray().map((td) => clean($(td).text()));

export function parseSemesters(html) {
  const $ = cheerio.load(html);
  return $("#semesterSubId option").toArray()
    .map((o) => ({ id: $(o).attr("value") ?? "", name: clean($(o).text()) }))
    .filter((s) => s.id);
}

export function parseTimetable(html) {
  const $ = cheerio.load(html);
  const courses = [];
  $("table.table tbody tr").each((_, row) => {
    const c = cellsOf($, row);
    if (c.length < 9) return;
    const code = c[2].split(" ")[0];
    if (!/^[A-Z]{3,}\d/.test(code)) return;
    const [slotPart, ...venuePart] = c[7].split(/\s+-\s+/);
    const slots = slotPart.split("+").map(clean).filter((s) => /^[A-Z]+\d+$/.test(s));
    const lab = slots.some((s) => /^L\d/.test(s));
    courses.push({
      key: `${code}(${lab ? "L" : "T"})`,
      code,
      title: clean(c[2].replace(code, "").replace(/^\s*-\s*/, "").replace(/\([^()]*\)\s*$/, "")),
      lab,
      slots,
      venue: clean(venuePart.join(" - ")),
      faculty: c[8],
      credits: Number(c[3].split(" ")[4]) || 0,
    });
  });
  return courses;
}

export function parseAttendance(html) {
  const $ = cheerio.load(html);
  const rows = [];
  $("table#AttendanceDetailDataTable tbody tr").each((_, row) => {
    const c = cellsOf($, row);
    if (c.length < 8) return;
    const match = c[2].match(/^([A-Z0-9]+)\s*-\s*(.+?)(?:\s*-\s*(Theory Only|Lab Only|Soft Skill|Embedded Lab|Embedded Theory))?$/);
    if (!match) return;
    const lab = /Lab/.test(match[3] ?? "");
    rows.push({
      key: `${match[1]}(${lab ? "L" : "T"})`,
      code: match[1],
      title: match[2],
      attended: Number.parseInt(c[5], 10) || 0,
      total: Number.parseInt(c[6], 10) || 0,
    });
  });
  return rows;
}

export function parseMarks(html) {
  const $ = cheerio.load(html);
  const courses = [];
  $("table.customTable > tbody > tr.tableContent").each((_, row) => {
    const c = cellsOf($, row);
    if (c.length < 9) return;
    const assessments = $(row).next("tr.tableContent")
      .find("table.customTable-level1 > tbody > tr.tableContent-level1").toArray()
      .map((r) => {
        const v = $(r).children("td").toArray().map((td) => clean($(td).find("output").text()));
        return {
          title: v[1],
          maxMark: Number(v[2]) || 0,
          weight: Number(v[3]) || 0,
          scored: Number(v[5]) || 0,
          weighted: Number(v[6]) || 0,
        };
      });
    if (!assessments.length) return;
    const lab = /^L\d/.test(c[7]);
    courses.push({ key: `${c[2]}(${lab ? "L" : "T"})`, code: c[2], title: c[3], type: c[4], assessments });
  });
  return courses;
}

export function parseExams(html) {
  const $ = cheerio.load(html);
  const exams = [];
  let type = "";
  $("table.customTable tr").each((_, row) => {
    const tds = $(row).children("td");
    if (tds.length === 1 && tds.attr("colspan") === "13") {
      type = clean(tds.text());
      return;
    }
    if (!type || !$(row).hasClass("tableContent")) return;
    const c = cellsOf($, row);
    if (c.length < 13) return;
    exams.push({ type, code: c[1], title: c[2], slot: c[5], date: c[6], session: c[7], reporting: c[8], time: c[9], venue: c[10], seat: clean(`${c[11]} ${c[12]}`) });
  });
  return exams;
}

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** Returns { "2027-01-05": { classes: boolean, order: "MON"|null, note } } for one month page. */
export function parseCalendar(html) {
  const $ = cheerio.load(html);
  const [monthName, year] = clean($("h4").first().text()).toUpperCase().split(" ");
  const month = MONTHS.indexOf(monthName) + 1;
  const days = {};
  if (!month || !/^\d{4}$/.test(year ?? "")) return days;
  $("table.calendar-table tbody tr td").each((_, td) => {
    const spans = $(td).find("span").toArray().map((s) => clean($(s).text()));
    const date = Number.parseInt(spans[0], 10);
    const note = spans.slice(1).filter(Boolean).join("; ");
    if (!date || !note) return;
    const classes = /instructional/i.test(note) && !/(no|non)[\s-]*instructional|holiday/i.test(note);
    const order = note.match(/(sun|mon|tues|wednes|thurs|fri|satur)day\s*(day\s*)?order/i);
    const key = `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
    days[key] = { classes, order: order ? WEEKDAYS.find((d) => order[1].toUpperCase().startsWith(d)) : null, note };
  });
  return days;
}
