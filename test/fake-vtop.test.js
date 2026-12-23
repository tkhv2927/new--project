// End-to-end run against a stand-in VTOP. It checks the plumbing and selectors
// as written; it cannot prove they match the real site.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

const tr = (cells, cls = "") => `<tr class="${cls}">${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
const out = (cells) => tr(cells.map((c) => `<output>${c}</output>`), "tableContent-level1");
const course = "BCSE202L - Data Structures - Theory Only";
const pages = {
  "/vtop/academics/common/StudentTimeTable": `<select id="semesterSubId"><option value="">--</option><option value="CH20262705">Winter 2026-27</option></select>`,
  "/vtop/processViewTimeTable": `<table class="table"><tbody>${tr(["1", "G", "BCSE202L - Data Structures ( Theory Only )", "3 0 0 0 3", "Core", "Reg", "CH001", "A1+TA1 - AB1-401", "A Faculty"])}</tbody></table>`,
  "/vtop/processViewStudentAttendance": `<table id="AttendanceDetailDataTable"><tbody>${tr(["1", "G", course, "x", "f", "30", "40", "75%"])}</tbody></table>`,
  "/vtop/examinations/doStudentMarkView": `<table class="customTable"><tbody>${tr(["1", "CH001", "BCSE202L", "Data Structures", "Theory Only", "CAL", "F", "A1+TA1", "Reg"], "tableContent")}<tr class="tableContent"><td><table class="customTable-level1"><tbody>${out(["1", "CAT 1", "50", "15", "Present", "40", "12"])}</tbody></table></td></tr></tbody></table>`,
  "/vtop/examinations/doSearchExamScheduleForStudent": `<table class="customTable"><tr><td colspan="13">FAT</td></tr>${tr(["1", "BCSE202L", "Data Structures", "TH", "CH001", "A1", "05-Jan-2027", "FN", "9:00", "9:30", "AB1-601", "-", "12"], "tableContent")}</table>`,
  "/vtop/processViewCalendar": `<h4>JANUARY 2027</h4><table class="calendar-table"><tbody><tr><td><span>4</span><span>Instructional Day</span></td><td><span>14</span><span>Holiday</span></td></tr></tbody></table>`,
};

test("sign in, pick a semester and sync", async (t) => {
  const vtop = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const form = new URLSearchParams(body);
      res.setHeader("Set-Cookie", "JSESSIONID=abc; Path=/");
      if (req.url === "/vtop/prelogin/setup") return res.end(`<input name="_csrf" value="c1">`);
      if (req.url === "/vtop/login" && req.method === "GET") return res.end(`<div id="captchaBlock"><img src="data:image/png;base64,AA=="></div>`);
      if (req.url === "/vtop/login") {
        res.writeHead(302, { Location: form.get("password") === "right" ? "/vtop/content" : "/vtop/bad" });
        return res.end();
      }
      if (req.url === "/vtop/content") return res.end(`<input name="_csrf" value="c2"><input id="authorizedID" value="24BCE0000">`);
      if (req.url === "/vtop/bad") return res.end("Invalid LoginId/Password");
      if (form.get("authorizedID") !== "24BCE0000" || form.get("_csrf") !== "c2") return res.writeHead(403).end();
      res.end(pages[req.url] ?? "");
    });
  });
  await new Promise((r) => vtop.listen(0, "127.0.0.1", r));
  process.env.VTOP_BASE_URL = `http://127.0.0.1:${vtop.address().port}`;
  const { server } = await import("../server/index.js");
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => [vtop, server].forEach((s) => (s.closeAllConnections(), s.close())));
  const base = `http://127.0.0.1:${server.address().port}`;
  let session = "";
  const call = async (path, body, method = "POST") => {
    const res = await fetch(base + path, { method, headers: { "X-Session": session, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    return { status: res.status, ...(await res.json()) };
  };
  const captcha = async () => (session = (await call("/api/captcha")).session);

  await captcha();
  const bad = await call("/api/login", { username: "x", password: "wrong", captcha: "a" });
  assert.equal(bad.status, 401);
  assert.match(bad.error, /password/);

  await captcha();
  assert.equal((await call("/api/login", { username: "x", password: "right", captcha: "a" })).ok, true);
  assert.equal((await call("/api/semesters", null, "GET")).semesters[0].id, "CH20262705");
  const { data, warnings } = await call("/api/sync", { semesterId: "CH20262705" });
  assert.deepEqual(warnings, []);
  assert.deepEqual(data.timetable[0].slots, ["A1", "TA1"]);
  assert.equal(data.timetable[0].venue, "AB1-401");
  assert.equal(data.attendance[0].key, data.timetable[0].key);
  assert.equal(data.marks[0].assessments[0].weighted, 12);
  assert.equal(data.exams[0].venue, "AB1-601");
  assert.equal(data.calendar["2027-01-14"].classes, false);

  await call("/api/logout");
  assert.equal((await call("/api/semesters", null, "GET")).status, 401);
  assert.equal((await fetch(`${base}/..%2fpackage.json`)).status, 404);
});
