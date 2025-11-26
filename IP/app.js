// app.js (AM/PM strict; whole-branch-at-same-time; roll ranges; BRANCH + DATE filters)
const state = {
  branches: [],          // [{id, name}]
  courses: [],           // [{id, name, branch}]
  enrollments: [],       // [{studentId, courseIds:[]}]
  coloredGraph: null,    // { nodes, colors: {nodeId: colorIndex} }
  dateMap: {},           // { colorIndex: "YYYY-MM-DD" }

  currentFilteredBranch: null, // e.g., "CSE"
  currentFilteredDate: null,   // e.g., "2025-11-05"

  // Rooms
  rooms: [],                // [{id, name}]
  studentsPerBranchExam: 210,
  chunkSizePerRoomPerBranch: 30,

  // Allocations for timetable/schedule logs
  allocationsByDate: {},    // { 'YYYY-MM-DD': [ {date,sessionCode,roomName,branch,courseName,count,rollFrom,rollTo,rollPrefix} ] }
};

const SESSIONS = [
  { code: "AM", label: "9:00 AM – 12:00 PM" },
  { code: "PM", label: "1:00 PM – 4:00 PM" }
];

const uid = (p="id") => `${p}-${Math.random().toString(36).slice(2,9)}`;
const el = id => document.getElementById(id);
function log(msg){ const box=el("activityLog"); const row=document.createElement("div");
  row.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`; box?.prepend(row); }

// ---------- UI refresh ----------
function refreshBranchUI(){
  el("branchCount").textContent = state.branches.length;
  const list = el("branchesList");
  list.innerHTML = state.branches.length
    ? `<table class="table"><thead><tr><th>Name</th></tr></thead>
        <tbody>${state.branches.map(b=>`<tr><td>${b.name}</td></tr>`).join("")}</tbody></table>`
    : `<p>No branches yet.</p>`;
  const branchSelect = el("branchSelect"), branchFilter = el("branchFilter");
  const opt = s => s.map(b=>`<option value="${b.name}">${b.name}</option>`).join("");
  branchSelect.innerHTML = `<option value="">Select Branch</option>${opt(state.branches)}`;
  branchFilter.innerHTML = `<option value="">All Branches</option>${opt(state.branches)}`;
}
function refreshCourseUI(){
  el("courseCount").textContent = state.courses.length;
  const list = el("coursesList");
  if (!state.courses.length){ list.innerHTML = `<p>No courses yet.</p>`; return; }
  list.innerHTML = `<table class="table"><thead><tr><th>Course</th><th>Branch</th><th>ID</th></tr></thead>
    <tbody>${state.courses.map(c=>`<tr><td>${c.name}</td><td>${c.branch}</td><td>${c.id}</td></tr>`).join("")}</tbody></table>`;
}
function refreshEnrollmentsUI(){
  const flat = [];
  state.enrollments.forEach(e => e.courseIds.forEach(cid => flat.push({ studentId: e.studentId, courseId: cid })));
  el("studentCount").textContent = new Set(state.enrollments.map(e=>e.studentId)).size;
  const list = el("enrollmentsList");
  list.innerHTML = flat.length
    ? `<table class="table"><thead><tr><th>Student</th><th>CourseId</th></tr></thead>
        <tbody>${flat.map(r=>`<tr><td>${r.studentId}</td><td>${r.courseId}</td></tr>`).join("")}</tbody></table>`
    : `<p>No enrollments imported.</p>`;
}

// schedule table (filtered by branch/date)
function renderScheduleTable(nodes, colorIndexById, dateMap){
  const b = state.currentFilteredBranch;
  const d = state.currentFilteredDate; // "YYYY-MM-DD"
  const items = nodes
    .map(n => ({...n, date: dateMap[colorIndexById[n.id]]}))
    .filter(n => (!b || n.branch === b) && (!d || n.date === d))
    .sort((a,b)=> a.date.localeCompare(b.date) || a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name));

  const rows = items.map(n => `<tr><td>${n.name}</td><td>${n.branch}</td><td>${n.date}</td></tr>`).join("");
  el("scheduleTable").innerHTML = `
    <table class="table">
      <thead><tr><th>Course</th><th>Branch</th><th>Exam Date</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="3">No rows for the selected filter.</td></tr>`}</tbody>
    </table>`;
}

function refreshRoomsUI() {
  const list = el("roomsList");
  if (!state.rooms.length) {
    list.innerHTML = `<p>No rooms yet. Add rooms, or click "Seed 10 Rooms".</p>`;
    return;
  }
  const rows = state.rooms.map(r => `<tr><td>${r.name}</td></tr>`).join("");
  list.innerHTML = `<table class="table"><thead><tr><th>Room</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------- auth helpers ----------
function canEdit() {
  const user = window.auth?.currentUser();
  return user && user.role === 'management';
}

function requireAuth() {
  if (!canEdit()) {
    alert('Only management users can perform this action.');
    return false;
  }
  return true;
}

// Apply role-based UI gating
function applyRoleGating() {
  if (window.auth) {
    window.auth.enforceStudentReadOnly();
  }
}

// ---------- events ----------
document.addEventListener("DOMContentLoaded", () => {
  // Apply role-based UI gating on page load
  if (window.auth) {
    applyRoleGating();
    
    // Update UI based on auth state
    const user = window.auth.currentUser();
    if (user) {
      const userBadge = document.getElementById('userBadge');
      if (userBadge) {
        userBadge.textContent = `${user.username} (${user.role})`;
      }
    }
    
    // Handle logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        window.auth.logout();
        window.location.href = 'login.html';
      };
    }
  }
  
  el("addBranchBtn").onclick = () => {
    if (!requireAuth()) return;
    const name = (el("branchName").value||"").trim();
    if(!name) return;
    if(state.branches.some(b=>b.name.toLowerCase()===name.toLowerCase())) return;
    state.branches.push({id: uid("branch"), name});
    el("branchName").value = "";
    refreshBranchUI(); log(`Added branch ${name}`);
  };
  el("addCourseBtn").onclick = () => {
    if (!requireAuth()) return;
    const branch = el("branchSelect").value;
    const name = (el("courseName").value||"").trim();
    if(!branch || !name) return;
    const courseId = `c-${name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`;
    state.courses.push({ id: courseId, name, branch });
    el("courseName").value = "";
    refreshCourseUI(); log(`Added course "${name}" to ${branch}`);
  };
  el("importCsvBtn").onclick = () => {
    if (!requireAuth()) return;
    parseCsvEnrollments();
  };
  el("generateBtn").onclick = () => {
    if (!requireAuth()) return;
    generateSchedule();
  };

  // Filters (live)
  el("branchFilter").onchange = () => {
    state.currentFilteredBranch = el("branchFilter").value || null;
    renderViz();
    refreshFilteredViews();
  };
  const dateFilter = el("dateFilter");
  if (dateFilter) {
    dateFilter.onchange = () => {
      state.currentFilteredDate = dateFilter.value || null; // keep as YYYY-MM-DD
      refreshFilteredViews();
    };
  }

  el("loadSampleBtn").onclick = () => {
    if (!requireAuth()) return;
    loadSampleData();
  };
  el("clearAllBtn").onclick = () => {
    if (!requireAuth()) return;
    Object.assign(state,{
      branches:[], courses:[], enrollments:[], coloredGraph:null, dateMap:{},
      currentFilteredBranch:null, currentFilteredDate:null,
      rooms:[], allocationsByDate:{}
    });
    refreshBranchUI(); refreshCourseUI(); refreshEnrollmentsUI();
    el("scheduleTable").innerHTML=""; el("graph").innerHTML=""; el("timetableWrap").innerHTML="";
    if (dateFilter) dateFilter.value = "";
    log("Cleared all data");
  };
  // Rooms
  el("addRoomBtn").onclick = () => {
    if (!requireAuth()) return;
    const name = (el("roomName").value || "").trim();
    if (!name) return;
    if (state.rooms.some(r => r.name.toLowerCase() === name.toLowerCase())) return;
    state.rooms.push({ id: uid("room"), name });
    el("roomName").value = "";
    refreshRoomsUI();
    log(`Added room ${name}`);
  };
  el("seedRoomsBtn").onclick = () => {
    if (!requireAuth()) return;
    if (state.rooms.length) { log("Rooms already exist; skipping seed."); return; }
    for (let i = 1; i <= 10; i++) {
      const name = `A${String(100 + i)}`;
      state.rooms.push({ id: uid("room"), name });
    }
    refreshRoomsUI();
    log("Seeded 10 rooms (A101–A110).");
  };

  refreshBranchUI(); 
  refreshCourseUI(); 
  refreshEnrollmentsUI();
  
  // Initial auth check
  if (window.auth) {
    window.auth.requireAuth();
  }
});

// re-render table/timetable (without regenerating schedule)
function refreshFilteredViews(){
  if (state.coloredGraph && state.dateMap) {
    const nodes = state.coloredGraph.nodes;
    const colorIndexById = state.coloredGraph.colors;
    renderScheduleTable(nodes, colorIndexById, state.dateMap);
    renderAllocationsLog(); // allocations below schedule
  }
  if (state.allocationsByDate && Object.keys(state.allocationsByDate).length) {
    const wrap = el("timetableWrap");
    if (wrap && wrap.innerHTML.trim()) renderBranchWiseTimetable();
  }
}

// ---------- CSV import ----------
function parseCsvEnrollments(){
  const file = el("csvInput").files?.[0];
  if(!file) { alert("Select a CSV file first."); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const lines = reader.result.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    const pairs = lines.map(l => {
      const [studentId, courseId] = l.split(",").map(x=>x?.trim());
      return studentId && courseId ? { studentId, courseId } : null;
    }).filter(Boolean);
    const map = new Map();
    pairs.forEach(p => {
      if(!map.has(p.studentId)) map.set(p.studentId, new Set());
      map.get(p.studentId).add(p.courseId);
    });
    state.enrollments = Array.from(map.entries()).map(([studentId, set]) => ({
      studentId, courseIds: Array.from(set)
    }));
    refreshEnrollmentsUI();
    log(`Imported ${pairs.length} enrollments for ${state.enrollments.length} student(s)`);
  };
  reader.readAsText(file);
}

// ---------- graph + DSATUR ----------
function buildConflictGraph(courses, enrollments){
  const adj = new Map(courses.map(c => [c.id, new Set()]));
  for(const { courseIds } of enrollments){
    for(let i=0;i<courseIds.length;i++){
      for(let j=i+1;j<courseIds.length;j++){
        const a = courseIds[i], b = courseIds[j];
        if(adj.has(a) && adj.has(b)){ adj.get(a).add(b); adj.get(b).add(a); }
      }
    }
  }
  // One exam per day per branch ⇒ branch clique
  const byBranch = {};
  for(const c of courses) (byBranch[c.branch] ||= []).push(c.id);
  for(const ids of Object.values(byBranch)){
    for(let i=0;i<ids.length;i++){
      for(let j=i+1;j<ids.length;j++){ adj.get(ids[i]).add(ids[j]); adj.get(ids[j]).add(ids[i]); }
    }
  }
  return adj;
}
function colorExamsDSATUR(adj){
  const V = Array.from(adj.keys());
  const colors = new Map();
  const neighborColors = new Map(V.map(v=>[v,new Set()]));
  const degree = new Map(V.map(v=>[v,adj.get(v).size]));
  let uncolored = new Set(V);
  while(uncolored.size){
    let best=null,bestSat=-1,bestDeg=-1;
    for(const v of uncolored){
      const sat = neighborColors.get(v).size, deg = degree.get(v);
      if(sat>bestSat || (sat===bestSat && deg>bestDeg)){ best=v; bestSat=sat; bestDeg=deg; }
    }
    const used = new Set(); for(const n of adj.get(best)) if(colors.has(n)) used.add(colors.get(n));
    let c=0; while(used.has(c)) c++;
    colors.set(best,c);
    for(const n of adj.get(best)) if(!colors.has(n)) neighborColors.get(n).add(c);
    uncolored.delete(best);
  }
  const maxColor = Math.max(...colors.values(), 0);
  return { colors, colorCount: maxColor+1 };
}
function makeDates(startDate, count) {
  const isWeekend = d => d.getDay() === 0 || d.getDay() === 6;
  const d = startDate ? new Date(startDate) : new Date();
  while (isWeekend(d)) d.setDate(d.getDate() + 1);
  const dateMap = {};
  let i = 0;
  while (i < count) {
    if (!isWeekend(d)) {
      dateMap[i] = d.toISOString().slice(0, 10);
      i++;
    }
    d.setDate(d.getDate() + 1);
  }
  return dateMap;
}

// ---------- STRICT AM/PM ALLOCATION (whole branch in one session) + ROLL NUMBERS ----------
const getBranchPrefix = (branch) => (branch?.trim()?.[0] || "x").toLowerCase();

function assignBranchesToSessions(examsForDate){
  const AM = [], PM = [];
  examsForDate
    .slice()
    .sort((a,b)=> a.branch.localeCompare(b.branch))
    .forEach((exam, idx) => (idx % 2 === 0 ? AM : PM).push(exam));
  return { AM, PM };
}
function buildChunksForBranchExams(examList, studentsPerBranchExam, chunkSize){
  const chunks = [];
  for (const exam of examList) {
    const chunksNeeded = Math.ceil(studentsPerBranchExam / chunkSize);
    for (let i = 0; i < chunksNeeded; i++) {
      const count = (i === chunksNeeded - 1)
        ? Math.min(chunkSize, studentsPerBranchExam - i * chunkSize)
        : chunkSize;
      chunks.push({ branch: exam.branch, courseName: exam.courseName, courseId: exam.courseId, count });
    }
  }
  return chunks;
}
function allocateOneSession(sessionCode, rooms){
  return rooms.map(() => ({ branches: new Map(), code: sessionCode }));
}
function placeAllChunksInSession(chunks, rooms, sessionCode, currentRoll){
  const availability = allocateOneSession(sessionCode, rooms);
  const allocations = [];
  const leftovers = [];

  for (const ch of chunks) {
    let remaining = ch.count;
    const prefix = getBranchPrefix(ch.branch);
    if (!currentRoll[ch.branch]) currentRoll[ch.branch] = 1;

    for (let r = 0; r < rooms.length && remaining > 0; r++) {
      const slot = availability[r];
      const branches = slot.branches;
      const existing = branches.get(ch.branch) || 0;
      const distinct = branches.size;

      const canAddBranch = branches.has(ch.branch) || distinct < 2;
      const branchRoomCap = 30 - existing;
      if (!canAddBranch || branchRoomCap <= 0) continue;

      const add = Math.min(branchRoomCap, remaining);
      const start = currentRoll[ch.branch];
      const end = start + add - 1;

      branches.set(ch.branch, existing + add);
      allocations.push({
        date: null,
        sessionCode,
        sessionLabel: (sessionCode === "AM" ? "9:00 AM – 12:00 PM" : "1:00 PM – 4:00 PM"),
        roomName: rooms[r].name,
        branch: ch.branch,
        courseName: ch.courseName,
        count: add,
        rollFrom: start,
        rollTo: end,
        rollPrefix: prefix
      });

      currentRoll[ch.branch] = end + 1;
      remaining -= add;
    }
    if (remaining > 0) leftovers.push({ ...ch, count: remaining });
  }
  return { allocations, leftovers };
}
function allocateRoomsForDate_STRICT(date, examsForDate, rooms, studentsPerBranchExam = 210, chunkSize = 30){
  const { AM, PM } = assignBranchesToSessions(examsForDate);
  const amChunks = buildChunksForBranchExams(AM, studentsPerBranchExam, chunkSize);
  const pmChunks = buildChunksForBranchExams(PM, studentsPerBranchExam, chunkSize);

  const all = [];
  const currentRoll = {};
  const { allocations: A, leftovers: LA } = placeAllChunksInSession(amChunks, rooms, "AM", currentRoll);
  const { allocations: P, leftovers: LP } = placeAllChunksInSession(pmChunks, rooms, "PM", currentRoll);
  A.forEach(x => x.date = date);
  P.forEach(x => x.date = date);
  all.push(...A, ...P);

  const unplaced = [...LA, ...LP].map(x => ({ date, branch: x.branch, courseName: x.courseName, count: x.count }));
  return { allocations: all, unplaced };
}
function allocateAllDays_STRICT(scheduleByDate, rooms, studentsPerBranchExam = 210, chunkSize = 30) {
  const result = { byDate: {}, unplaced: [] };
  for (const [date, exams] of Object.entries(scheduleByDate)) {
    const { allocations, unplaced } = allocateRoomsForDate_STRICT(
      date, exams, rooms, studentsPerBranchExam, chunkSize
    );
    result.byDate[date] = allocations;
    if (unplaced.length) result.unplaced.push(...unplaced);
  }
  return result;
}

// ---------- schedule generation ----------
function generateSchedule(){
  if(!state.courses.length){ el("scheduleTable").innerHTML = `<p>Add some courses first.</p>`; return; }
  const courses = state.courses.slice();

  const adj = buildConflictGraph(courses, state.enrollments);
  const { colors, colorCount } = colorExamsDSATUR(adj);

  const nodes = courses.map(c => ({ id: c.id, name: c.name, branch: c.branch }));
  const colorIndexById = {};
  nodes.forEach(n => { colorIndexById[n.id] = colors.get(n.id); });

  const startDate = el("startDate").value || null;
  const dateMap = makeDates(startDate, colorCount);

  state.coloredGraph = { nodes, colors: colorIndexById };
  state.dateMap = dateMap;

  // Build (date -> exams) map
  const scheduleByDate = {};
  nodes.forEach(n => {
    const colorIdx = colorIndexById[n.id];
    const date = dateMap[colorIdx];
    (scheduleByDate[date] ||= []).push({
      branch: n.branch,
      courseName: n.name,
      courseId: n.id
    });
  });

  // Ensure rooms exist
  if (!state.rooms.length) {
    for (let i = 1; i <= 10; i++) {
      const name = `A${String(100 + i)}`;
      state.rooms.push({ id: uid("room"), name });
    }
    refreshRoomsUI();
    log("No rooms found; auto-seeded 10 rooms (A101–A110).");
  }

  const { byDate, unplaced } = allocateAllDays_STRICT(
    scheduleByDate,
    state.rooms,
    state.studentsPerBranchExam,
    state.chunkSizePerRoomPerBranch
  );

  state.allocationsByDate = byDate;

  // Render schedule table (with current filters)
  renderScheduleTable(nodes, colorIndexById, dateMap);

  // Render allocations below schedule (with current filters)
  renderAllocationsLog(unplaced);

  el("examDays").textContent = Object.keys(state.dateMap).length;

  renderViz();
  log(`Generated schedule: strict AM/PM, roll numbers per branch.`);
}

// allocations under schedule (filtered by branch/date)
function renderAllocationsLog(unplacedInput){
  const container = el("scheduleTable");
  const b = state.currentFilteredBranch;
  const d = state.currentFilteredDate;

  // remove old logs/warnings
  container.querySelectorAll(".alloc-log, .capacity-warn").forEach(t => t.remove());

  const byDate = state.allocationsByDate || {};
  const dates = Object.keys(byDate).sort().filter(dt => !d || dt === d);

  const html = dates.map(date => {
    const items = byDate[date].filter(a => (!b || a.branch === b));
    if (!items.length) return "";
    const rows = items.map(a => `
      <tr>
        <td>${date}</td>
        <td>${a.sessionCode}</td>
        <td>${a.roomName}</td>
        <td>${a.branch}</td>
        <td>${a.courseName}</td>
        <td>${a.rollPrefix}${a.rollFrom}–${a.rollPrefix}${a.rollTo} (${a.count})</td>
      </tr>`).join("");

    return `
      <div class="data-table alloc-log">
        <h3 class="mt-3">Seating Allocations — ${date}</h3>
        <div class="table-responsive">
          <table class="table">
            <thead>
              <tr><th>Date</th><th>Session</th><th>Room</th><th>Branch</th><th>Course</th><th>Rolls (count)</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>`;
  }).join("");

  // filter unplaced
  const unplaced = (unplacedInput || []).filter(u => (!b || u.branch === b) && (!d || u.date === d));
  const warn = unplaced.length
    ? `<div class="section capacity-warn" style="border-left:4px solid var(--danger-color)">
         <strong>Capacity insufficient for strict AM/PM:</strong>
         <ul>${unplaced.slice(0,20).map(l => `<li>${l.date} — ${l.branch} / ${l.courseName} : ${l.count} unplaced</li>`).join("")}</ul>
         <div class="hint">Add more rooms, increase per-room branch cap (30), or lower <b>studentsPerBranchExam</b> in app.js.</div>
       </div>`
    : "";

  container.insertAdjacentHTML("beforeend", warn + html || "");
}

// ---------- Visualization bridge (keeps branch filter; date filter not applied here) ----------
function renderViz(){
  const { coloredGraph, dateMap, currentFilteredBranch } = state;
  if(!coloredGraph){ d3.select("#graph").html(`<div style="text-align:center;padding:20px;color:#6c757d">Generate a schedule to see the visualization</div>`); return; }
  window.visualizeHierarchicalGraph(coloredGraph, dateMap, { currentFilteredBranch });
}
window.addEventListener("resize", () => { if(state.coloredGraph) renderViz(); });

// ---------- BRANCH-WISE TIMETABLE (AM/PM only, shows roll ranges) with date filter ----------
function renderBranchWiseTimetable(){
  const wrap = el("timetableWrap");
  wrap.innerHTML = "";
  const byDate = state.allocationsByDate;
  if (!byDate || !Object.keys(byDate).length) {
    wrap.innerHTML = `<p>Generate the schedule first, then click <b>Build / Refresh Timetable</b>.</p>`;
    return;
  }

  const sessions = ["AM","PM"];
  const selBranch = state.currentFilteredBranch;
  const selDate = state.currentFilteredDate;

  const dates = Object.keys(byDate).sort().filter(dt => !selDate || dt === selDate);
  const branches = (selBranch ? [selBranch] : state.branches.map(b => b.name)).sort();

  const html = branches.map(branch => {
    // map[date][session] -> rows for this branch
    const cell = {};
    dates.forEach(d => { cell[d] = {}; sessions.forEach(s => cell[d][s] = []); });
    dates.forEach(d => {
      byDate[d].forEach(a => { if (a.branch === branch) cell[d][a.sessionCode].push(a); });
    });

    // if no rows for this branch after filtering, skip
    const hasAny = dates.some(d => sessions.some(s => cell[d][s].length));
    if (!hasAny) return "";

    const header = `<thead><tr><th style="min-width:130px">Date</th>${sessions.map(s=>`<th>${s}</th>`).join("")}</tr></thead>`;
    const rows = dates.map(date => {
      const tds = sessions.map(s => {
        const arr = cell[date][s];
        if (!arr || !arr.length) return `<td></td>`;
        const courseName = (arr[0]?.courseName) || "";
        const parts = arr.map(x => `<span class="chip"><b>${x.roomName}</b>: ${x.rollPrefix}${x.rollFrom}–${x.rollPrefix}${x.rollTo}</span>`).join("");
        return `<td><div class="chips">${parts} &nbsp;•&nbsp;<b>${courseName}</b></div></td>`;
      }).join("");
      return `<tr><td><b>${date}</b></td>${tds}</tr>`;
    }).join("");

    return `
      <div class="data-table">
        <h3>Branch ${branch}</h3>
        <div class="table-responsive">
          <table class="table">${header}<tbody>${rows}</tbody></table>
        </div>
      </div>`;
  }).join("");

  wrap.innerHTML = html || `<p>No allocations to display for the selected filter.</p>`;
}

// expose timetable build & export
window.__buildTimetable = () => {
  if (!state.allocationsByDate || !Object.keys(state.allocationsByDate).length) {
    log("No allocations yet. Generate schedule first.");
    alert("Generate schedule first (Schedule tab).");
    return;
  }
  renderBranchWiseTimetable();
  log("Built branch-wise timetable (filtered by branch/date).");
};

// CSV export (still exports ALL; tell me if you want filtered CSV)
function exportTimetableCSV(){
  if (!state.allocationsByDate || !Object.keys(state.allocationsByDate).length) {
    alert("Nothing to export. Build timetable after generating schedule.");
    return;
  }
  const rows = [["branch","date","session","course","room","roll_prefix","roll_from","roll_to","count"]];
  Object.keys(state.allocationsByDate).sort().forEach(date => {
    state.allocationsByDate[date].forEach(a => {
      rows.push([a.branch, date, a.sessionCode, a.courseName, a.roomName, a.rollPrefix, a.rollFrom, a.rollTo, a.count]);
    });
  });
  const csv = rows.map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], {type:"text/csv"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "branch_timetable_AM_PM_with_rolls.csv"; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 500);
}
window.__exportTimetableCSV = exportTimetableCSV;

// ---------- sample ----------
function loadSampleData(){
  state.branches = ["CSE","ECE","EEE","MECH","CIVIL"].map(n => ({ id: uid("branch"), name: n }));
  const sample = {
    CSE:["Data Structures","Algorithms","DBMS","Networks","OS"],
    ECE:["Digital Electronics","Signals","VLSI","Comm Systems","Embedded"],
    EEE:["Circuits","Power Systems","Machines","Power Electronics","Control Systems"],
    MECH:["Thermodynamics","Fluid Mechanics","Machine Design","Heat Transfer","Manufacturing"],
    CIVIL:["Structural Analysis","Concrete Tech","Geotechnical","Transportation","Environmental"]
  };
  state.courses = [];
  Object.entries(sample).forEach(([branch, arr]) => {
    arr.forEach(name => {
      const id = `c-${name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}`;
      state.courses.push({ id, name, branch });
    });
  });

  const students = [
    { studentId:"S1", courseIds:["c-data-structures","c-algorithms","c-digital-electronics"] },
    { studentId:"S2", courseIds:["c-dbms","c-circuits","c-thermodynamics"] },
    { studentId:"S3", courseIds:["c-networks","c-signals","c-structural-analysis"] },
    { studentId:"S4", courseIds:["c-os","c-vlsi","c-power-systems"] },
    { studentId:"S5", courseIds:["c-embedded","c-machine-design","c-geotechnical"] }
  ];
  const existing = new Set(state.courses.map(c=>c.id));
  state.enrollments = students.map(s => ({
    studentId: s.studentId,
    courseIds: s.courseIds.filter(id => existing.has(id))
  }));

  refreshBranchUI(); refreshCourseUI(); refreshEnrollmentsUI();
  log("Loaded sample branches, courses, and demo enrollments.");
}
