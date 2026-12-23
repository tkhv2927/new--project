// Minimal VTOP (VIT Chennai) client. Endpoints adapted from UniCC (MIT).
import http from "node:http";
import https from "node:https";
import * as cheerio from "cheerio";
import { parseSemesters, parseTimetable, parseAttendance, parseMarks, parseExams, parseCalendar } from "./parsers.js";

const BASE = process.env.VTOP_BASE_URL || "https://vtopcc.vit.ac.in";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

export class VtopError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

export class VtopSession {
  cookies = new Map();
  csrf = "";
  authorizedID = "";

  request(path, { form, binary = false } = {}) {
    const url = new URL(path, BASE);
    if (url.origin !== new URL(BASE).origin) return Promise.reject(new VtopError("VTOP redirected to another site."));
    const body = form ? new URLSearchParams(form).toString() : null;
    const headers = { "User-Agent": UA, Referer: `${BASE}/vtop/open/page` };
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    if (body !== null) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      headers["Content-Length"] = Buffer.byteLength(body);
    }
    const options = { method: body === null ? "GET" : "POST", headers, timeout: 45000 };
    // Certificate checking stays on unless you turn it off yourself (see README).
    if (process.env.VTOP_INSECURE_TLS === "1") options.rejectUnauthorized = false;

    return new Promise((resolve, reject) => {
      const req = (url.protocol === "https:" ? https : http).request(url, options, (res) => {
        for (const line of res.headers["set-cookie"] ?? []) {
          const [pair] = line.split(";");
          const i = pair.indexOf("=");
          if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("error", reject);
        res.on("end", () => {
          const data = Buffer.concat(chunks);
          resolve({ status: res.statusCode, location: res.headers.location, type: res.headers["content-type"], body: binary ? data : data.toString("utf8") });
        });
      });
      req.on("timeout", () => req.destroy(new Error("timed out")));
      req.on("error", (err) => {
        const hint = /certificate/i.test(err.message) ? " See 'Certificate errors' in the README." : "";
        reject(new VtopError(`Could not reach VTOP: ${err.message}.${hint}`));
      });
      req.end(body ?? undefined);
    });
  }

  /** Opens the login page and returns the captcha image as a data URL. */
  async startLogin() {
    for (let attempt = 0; attempt < 6; attempt++) {
      this.cookies.clear();
      const setup = await this.request("/vtop/prelogin/setup");
      const csrf = cheerio.load(setup.body)("input[name=_csrf]").val();
      if (!csrf) continue;
      await this.request("/vtop/prelogin/setup", { form: { _csrf: csrf, flag: "VTOP" } });
      const page = cheerio.load((await this.request("/vtop/login")).body);
      const src = page("#captchaBlock img").attr("src");
      // VTOP sometimes serves reCAPTCHA instead of an image; a fresh session usually gets an image.
      if (!src) continue;
      this.csrf = page("input[name=_csrf]").val() || csrf;
      if (src.startsWith("data:image")) return src;
      const img = await this.request(src, { binary: true });
      return `data:${img.type || "image/jpeg"};base64,${img.body.toString("base64")}`;
    }
    throw new VtopError("VTOP did not give an image captcha. Try again in a moment.");
  }

  async login(username, password, captcha) {
    let res = await this.request("/vtop/login", { form: { _csrf: this.csrf, username, password, captchaStr: captcha } });
    res = await this.request(res.status === 302 && res.location ? res.location : "/vtop/open/page");
    return this.readDashboard(res.body);
  }

  async submitOtp(otp) {
    const res = await this.request("/vtop/validateSecurityOtp", { form: { otpCode: otp, _csrf: this.csrf } });
    let json;
    try {
      json = JSON.parse(res.body);
    } catch {
      throw new VtopError("VTOP returned an unexpected OTP response.");
    }
    if (json.status !== "SUCCESS") throw new VtopError(json.message || "Wrong OTP.", 401);
    return this.readDashboard((await this.request(json.redirectUrl || "/vtop/open/page")).body);
  }

  readDashboard(html) {
    const $ = cheerio.load(html);
    const csrf = $("input[name=_csrf]").last().val();
    const id = $("#authorizedID").val() || $("#authorizedIDX").val() || $("input[name=authorizedid]").val();
    if (id && csrf) {
      this.authorizedID = id;
      this.csrf = csrf;
      return { ok: true };
    }
    if (/securityOtp|otpCode/i.test(html)) {
      if (csrf) this.csrf = csrf;
      return { otpRequired: true };
    }
    if (/invalid\s*captcha/i.test(html)) throw new VtopError("Wrong captcha.", 401);
    if (/invalid\s*(user\s*name|login\s*id|user\s*id)\s*\/\s*password/i.test(html)) throw new VtopError("Wrong registration number or password.", 401);
    if (/password\s*(has\s*)?expired|3\s*months/i.test(html)) throw new VtopError("Your VTOP password has expired. Change it on VTOP first.", 401);
    throw new VtopError("Sign-in failed and VTOP gave no reason this app recognises.", 401);
  }

  async page(path, fields) {
    if (!this.authorizedID) throw new VtopError("Not signed in.", 401);
    const res = await this.request(path, { form: { authorizedID: this.authorizedID, _csrf: this.csrf, x: new Date().toUTCString(), ...fields } });
    if (res.status === 302 || res.status === 401 || res.status === 403 || /id="(vtopLoginForm|stdForm)"/.test(res.body)) {
      throw new VtopError("Your VTOP session expired. Sign in again.", 401);
    }
    if (res.status >= 400) throw new VtopError(`VTOP answered with error ${res.status}.`);
    return res.body;
  }

  async semesters() {
    return parseSemesters(await this.page("/vtop/academics/common/StudentTimeTable", { verifyMenu: "true" }));
  }

  /** Fetches every section. A section that fails is left out and reported in `warnings`. */
  async sync(semesterSubId) {
    const data = { semesterId: semesterSubId, syncedAt: new Date().toISOString() };
    const warnings = [];
    const section = async (name, work) => {
      try {
        const value = await work();
        if (Object.keys(value).length) data[name] = value;
        else warnings.push(`No ${name} found for this semester.`);
      } catch (err) {
        if (err.status === 401) throw err;
        warnings.push(`Could not load ${name}: ${err.message}`);
      }
    };
    const fields = { semesterSubId };
    await section("timetable", async () => parseTimetable(await this.page("/vtop/processViewTimeTable", fields)));
    await section("attendance", async () => parseAttendance(await this.page("/vtop/processViewStudentAttendance", fields)));
    await section("marks", async () => parseMarks(await this.page("/vtop/examinations/doStudentMarkView", fields)));
    await section("exams", async () => parseExams(await this.page("/vtop/examinations/doSearchExamScheduleForStudent", fields)));
    await section("calendar", async () => {
      const days = {};
      for (const calDate of semesterMonths(semesterSubId)) {
        const html = await this.page("/vtop/processViewCalendar", { semSubId: semesterSubId, calDate, classGroupId: "ALL" });
        Object.assign(days, parseCalendar(html));
      }
      return days;
    });
    return { data, warnings };
  }
}

/** Semester ids look like CH20262705: academic year 2026-27, term 05 (winter). */
export function semesterMonths(id) {
  const year = Number(id.slice(2, 6));
  const term = id.slice(-2);
  if (term === "01") return ["JUL", "AUG", "SEP", "OCT", "NOV"].map((m) => `01-${m}-${year}`);
  if (term === "05") return [`01-DEC-${year}`, ...["JAN", "FEB", "MAR", "APR", "MAY"].map((m) => `01-${m}-${year + 1}`)];
  return ["MAY", "JUN", "JUL"].map((m) => `01-${m}-${year + 1}`);
}
