import { toKey, fromKey, addDays, percent, canMiss, mustAttend, dayInfo, classesOn, planLeave, markTarget, examKey, deadlines } from "./logic.js";
import { demoData } from "./demo.js";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const load = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(`vitdesk.${k}`)) ?? fallback; } catch { return fallback; }
};
const save = (k, v) => localStorage.setItem(`vitdesk.${k}`, JSON.stringify(v));

const today = () => toKey(new Date());
const state = {
  data: load("data", null),
  tasks: load("tasks", []),
  target: load("target", 75),
  goal: load("goal", 80),
  tab: "today",
  date: today(),
  from: today(),
  to: addDays(today(), 3),
};

const clock = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
const niceDate = (k) => (k ? fromKey(k).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "No date");
const card = (html) => `<div class="card">${html}</div>`;
const grid = (cards, empty) => (cards.length ? `<div class="grid">${cards.join("")}</div>` : `<p class="muted">${empty}</p>`);
const targetField = () => `<label>Minimum attendance %<input type="number" data-set="target" min="1" max="99" step="0.01" value="${state.target}"></label>`;

function attendanceTag(a, units = 1) {
  if (!a) return `<span class="muted">No attendance yet</span>`;
  const spare = canMiss(a.attended, a.total, state.target);
  if (spare >= units) return `<span class="tag good">Can skip · ${spare} spare</span>`;
  const need = mustAttend(a.attended, a.total, state.target);
  return need ? `<span class="tag bad">Attend next ${need}</span>` : `<span class="tag warn">Attend · no margin</span>`;
}

const views = {
  today() {
    const { timetable = [], attendance = [], calendar } = state.data;
    const byKey = new Map(attendance.map((a) => [a.key, a]));
    const info = dayInfo(calendar, state.date);
    const now = new Date().getHours() * 60 + new Date().getMinutes();
    let nextFound = false;
    const classes = classesOn(timetable, calendar, state.date).map((c) => {
      const a = byKey.get(c.course.key);
      let when = "";
      if (state.date === today() && c.end > now && !nextFound) {
        nextFound = true;
        when = c.start <= now ? " · Now" : " · Next";
      }
      return card(`<div class="row"><b>${clock(c.start)} – ${clock(c.end)}${when}</b><span>${esc(c.course.venue)}</span></div>
        <div>${esc(c.course.title)}</div><div class="muted">${esc(c.course.code)} · ${esc(c.slot)}</div>
        <div class="row">${attendanceTag(a, c.units)}<span class="muted">${a ? `${percent(a.attended, a.total).toFixed(1)}%` : ""}</span></div>`);
    });
    const all = [...attendance].sort((a, b) => percent(a.attended, a.total) - percent(b.attended, b.total)).map((a) => {
      const p = percent(a.attended, a.total);
      const tone = p < state.target ? "bad" : canMiss(a.attended, a.total, state.target) ? "good" : "warn";
      return card(`<div class="row"><span>${esc(a.title)}</span><b class="${tone}">${p.toFixed(1)}%</b></div>
        <div class="row"><span class="muted">${esc(a.key)} · ${a.attended}/${a.total}</span>${attendanceTag(a)}</div>
        <div class="bar ${tone}"><i style="width:${Math.min(100, p)}%"></i></div>`);
    });
    return `<div class="form"><label>Date<input type="date" data-set="date" value="${state.date}"></label>${targetField()}</div>
      <h2>${niceDate(state.date)}</h2>
      ${info.note ? `<div class="notice">${esc(info.note)}</div>` : ""}
      ${info.estimated ? `<p class="muted">No academic calendar for this date, so holidays are not accounted for.</p>` : ""}
      ${grid(classes, "No classes.")}
      <h2>Attendance</h2>${grid(all, "No attendance data.")}`;
  },

  leave() {
    const form = `<div class="form"><label>First day away<input type="date" data-set="from" value="${state.from}"></label>
      <label>Last day away<input type="date" data-set="to" value="${state.to}"></label>${targetField()}</div>`;
    if (state.to < state.from) return `${form}<p class="bad">The last day is before the first day.</p>`;
    const plan = planLeave(state.data, state.from, state.to, state.target);
    const below = plan.courses.filter((c) => c.missed && c.after < state.target).length;
    return `${form}
      <h2 class="${below ? "bad" : "good"}">${plan.classDays} class day(s) missed · ${below ? `${below} course(s) end below ${state.target}%` : "no course drops below your minimum"}</h2>
      ${plan.estimated ? `<div class="notice">Some dates have no academic calendar. Monday to Friday is assumed.</div>` : ""}
      ${grid(plan.courses.map((c) => card(`<div class="row"><span>${esc(c.title)}</span><b class="${c.after < state.target ? "bad" : "good"}">${c.after.toFixed(1)}%</b></div>
        <div class="row muted"><span>${esc(c.key)} · misses ${c.missed}</span><span>now ${c.before.toFixed(1)}%</span></div>
        ${c.recover ? `<div class="tag warn">Then attend ${c.recover} in a row to recover</div>` : ""}`)), "No attendance data.")}
      <p class="muted">Each lab period counts as one class. On-duty leave is not included.</p>`;
  },

  marks() {
    const goals = [["S", 90], ["A", 80], ["B", 70], ["C", 60], ["D", 55], ["E", 50]];
    const cards = (state.data.marks || []).map((course) => {
      const r = markTarget(course.assessments, state.goal);
      const verdict = r.status === "secured" ? `<span class="tag good">Target already reached</span>`
        : r.status === "out" ? `<span class="tag bad">Target not reachable</span>`
        : `<span class="tag ${r.needed > 75 ? "warn" : "good"}">Need ${r.needed.toFixed(1)}% of the remaining ${+r.remaining.toFixed(1)} marks</span>`;
      return card(`<div class="row"><span>${esc(course.title)}</span><b>${r.earned.toFixed(1)} / ${+r.graded.toFixed(1)}</b></div>
        <div class="muted">${esc(course.code)} · ${esc(course.type)}</div>
        ${course.assessments.map((a) => `<div class="row muted"><span>${esc(a.title)}</span><span>${a.scored}/${a.maxMark} → ${a.weighted.toFixed(1)}/${a.weight}</span></div>`).join("")}
        <div>${verdict}</div>`);
    });
    return `<div class="form"><label>Target total out of 100<input type="number" data-set="goal" min="1" max="100" value="${state.goal}"></label></div>
      <div class="form">${goals.map(([g, v]) => `<button data-goal="${v}">${g} · ${v}</button>`).join("")}</div>
      <div class="notice">Grade cut-offs are guesses. Under relative grading the real ones depend on your class.</div>
      ${grid(cards, "No marks published yet.")}`;
  },

  deadlines() {
    const items = deadlines(state.data.exams, state.tasks, today()).map((d) => {
      const days = d.date ? Math.round((fromKey(d.date) - fromKey(today())) / 864e5) : null;
      const left = days === null ? "" : days < 0 ? `${-days}d overdue` : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`;
      return card(`<div class="row"><b>${esc(d.title)}</b><span class="tag ${days !== null && days <= 2 ? "bad" : days <= 7 ? "warn" : "good"}">${left}</span></div>
        <div class="muted">${niceDate(d.date)}${d.detail ? ` · ${esc(d.detail)}` : ""}</div>
        ${d.kind === "task" ? `<button data-done="${esc(d.id)}">Done</button>` : ""}`);
    });
    return `<form class="form" id="task"><label>Task<input name="title" required maxlength="120" placeholder="Assignment, fee, record…"></label>
      <label>Due<input type="date" name="date" required value="${today()}"></label><button class="primary">Add</button></form>
      <h2>Coming up</h2>${grid(items, "Nothing due.")}`;
  },
};

function welcome() {
  return `<h2>Your VTOP, on one screen</h2>
    <p class="muted">For VIT Chennai. Sync with VTOP, or look around with made-up data first.</p>
    <div class="form"><button class="primary" data-action="sync">Sync VTOP</button><button data-action="demo">Try sample data</button></div>`;
}

function render() {
  for (const b of $("#tabs").children) b.toggleAttribute("aria-current", false), b.dataset.tab === state.tab && b.setAttribute("aria-current", "page");
  $("#tabs").hidden = !state.data;
  const d = state.data;
  $("#status").textContent = !d ? "" : d.demo ? "Sample data" : `Synced ${new Date(d.syncedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
  const warnings = (d?.warnings || []).map((w) => `<div class="notice">${esc(w)}</div>`).join("");
  $("#view").innerHTML = d ? `${warnings}${views[state.tab]()}${d.demo ? `<p><button data-action="clear">Clear sample data</button></p>` : `<p><button data-action="clear">Delete data from this device</button></p>`}` : welcome();
}

/* ---------- VTOP sync ---------- */
let session = "";
const dialog = $("#dialog");

async function api(path, body, method = "POST") {
  const res = await fetch(path, { method, headers: { "X-Session": session, ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({ error: "The server did not answer properly." }));
  if (!res.ok) throw new Error(json.error);
  return json;
}

function showStep(html, onSubmit) {
  dialog.innerHTML = `<form>${html}<div id="error" class="bad" role="alert"></div>
    <div class="row"><button type="button" data-close>Cancel</button>${onSubmit ? `<button class="primary">Continue</button>` : ""}</div></form>`;
  $("[data-close]", dialog).onclick = () => dialog.close();
  $("form", dialog).onsubmit = async (e) => {
    e.preventDefault();
    const button = $("button.primary", dialog);
    button.disabled = true;
    $("#error", dialog).textContent = "";
    try {
      await onSubmit(Object.fromEntries(new FormData(e.target)));
    } catch (err) {
      $("#error", dialog).textContent = err.message;
      button.disabled = false;
    }
  };
  if (!dialog.open) dialog.showModal();
}

async function loginStep(message = "", username = load("regno", "")) {
  showStep(`<p>Getting the captcha from VTOP…</p>`);
  try {
    session = "";
    const captcha = await api("/api/captcha");
    session = captcha.session;
    showStep(`<b>Sign in to VTOP</b>
      <label>Registration number<input name="username" required autocomplete="username" value="${esc(username)}"></label>
      <label>VTOP password<input name="password" type="password" required autocomplete="current-password"></label>
      <img src="${esc(captcha.image)}" alt="Captcha from VTOP">
      <label>Captcha<input name="captcha" required autocomplete="off" autocapitalize="characters"></label>
      <div class="muted">Your password goes to VTOP through this app's server and is not saved.</div>`,
    async (form) => {
      save("regno", form.username);
      try {
        const result = await api("/api/login", form);
        if (result.otpRequired) return otpStep();
        await semesterStep();
      } catch (err) {
        // A captcha works once, so fetch a new one after any failure.
        await loginStep(err.message, form.username);
      }
    });
    $("#error", dialog).textContent = message;
  } catch (err) {
    showStep(`<p class="bad">${esc(message || err.message)}</p>`);
  }
}

function otpStep() {
  showStep(`<b>Enter the OTP from VTOP</b><label>OTP<input name="otp" required autocomplete="one-time-code"></label>`, async ({ otp }) => {
    await api("/api/otp", { otp });
    await semesterStep();
  });
}

async function semesterStep() {
  const { semesters } = await api("/api/semesters", null, "GET");
  if (!semesters.length) throw new Error("VTOP returned no semesters.");
  const last = load("semester", "");
  showStep(`<b>Choose a semester</b><label>Semester<select name="semesterId">${semesters.map((s) => `<option value="${esc(s.id)}" ${s.id === last ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>`, async ({ semesterId }) => {
    const { data, warnings } = await api("/api/sync", { semesterId });
    if (!data.timetable && !data.attendance && !data.marks && !data.exams) throw new Error(warnings.join(" "));
    // Keep the last good copy of a section that failed this time, for the same semester only.
    const previous = state.data?.semesterId === semesterId ? state.data : {};
    if (state.data?.demo) state.tasks = [], save("tasks", state.tasks);
    state.data = { ...previous, ...data, warnings };
    save("data", state.data);
    save("semester", semesterId);
    api("/api/logout").catch(() => {});
    dialog.close();
    render();
  });
}

/* ---------- events ---------- */
$("#sync").onclick = () => loginStep();
$("#tabs").onclick = (e) => {
  if (!e.target.dataset.tab) return;
  state.tab = e.target.dataset.tab;
  render();
};
$("#view").addEventListener("change", (e) => {
  const key = e.target.dataset.set;
  if (!key || !e.target.value) return;
  if (key === "target" || key === "goal") {
    const n = Number(e.target.value);
    if (!(n >= 1 && n <= (key === "target" ? 99 : 100))) return render();
    state[key] = n;
    save(key, n);
  } else state[key] = e.target.value;
  render();
});
$("#view").addEventListener("click", (e) => {
  const { action, goal, done } = e.target.dataset;
  if (action === "sync") return loginStep();
  if (action === "demo") {
    const demo = demoData(today());
    state.data = demo.data;
    state.tasks = demo.tasks;
  } else if (action === "clear") {
    if (!state.data.demo && !confirm("Delete synced data and tasks from this device?")) return;
    state.data = null;
    state.tasks = [];
  } else if (goal) {
    state.goal = Number(goal);
    save("goal", state.goal);
    return render();
  } else if (done) {
    state.tasks = state.tasks.map((t) => (t.id === done ? { ...t, done: true } : t));
  } else return;
  save("data", state.data);
  save("tasks", state.tasks);
  render();
});
$("#view").addEventListener("submit", (e) => {
  e.preventDefault();
  const { title, date } = Object.fromEntries(new FormData(e.target));
  if (!title.trim()) return;
  state.tasks.push({ id: `${Date.now()}`, title: title.trim(), date, done: false });
  save("tasks", state.tasks);
  render();
});

render();
