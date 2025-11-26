// auth.js — super-light localStorage auth (demo only)
(function () {
  const USERS_KEY = "exam_users";
  const SESSION_KEY = "exam_session";

  function loadUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || []; }
    catch { return []; }
  }
  
  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }
  
  function hash(s) { // demo hash (not secure) — for evaluation only
    let h = 0, i = 0, len = s.length;
    while (i < len) { h = ((h << 5) - h + s.charCodeAt(i++)) | 0; }
    return String(h);
  }

  function register({ username, password, role }) {
    username = (username || "").trim();
    if (!username || !password || !role) throw new Error("All fields required.");
    const users = loadUsers();
    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      throw new Error("Username already exists.");
    }
    users.push({ username, pass: hash(password), role });
    saveUsers(users);
    return true;
  }

  function login({ username, password }) {
    const users = loadUsers();
    const u = users.find(u => u.username.toLowerCase() === (username || "").toLowerCase());
    if (!u || u.pass !== hash(password || "")) throw new Error("Invalid credentials.");
    localStorage.setItem(SESSION_KEY, JSON.stringify({ username: u.username, role: u.role }));
    return { username: u.username, role: u.role };
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function currentUser() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); }
    catch { return null; }
  }

  function requireAuth(redirectTo = "login.html") {
    if (!currentUser()) {
      window.location.replace(redirectTo);
    }
  }

  function isStudent() {
    const s = currentUser();
    return s && s.role === "student";
  }

  function isManagement() {
    const s = currentUser();
    return s && s.role === "management";
  }

  function enforceStudentReadOnly() {
    const s = currentUser();
    if (!s || s.role !== "student") return;

    // Disable buttons/inputs that mutate data
    document.querySelectorAll('[data-manage="true"]').forEach(el => {
      el.disabled = true;
      el.classList.add("is-disabled");
      if (el.tagName === "A") el.style.pointerEvents = "none";
    });
  }

  window.auth = {
    register, 
    login, 
    logout, 
    currentUser, 
    requireAuth,
    isStudent,
    isManagement,
    enforceStudentReadOnly,
    _debug: { loadUsers, saveUsers } // for testing
  };
})();
