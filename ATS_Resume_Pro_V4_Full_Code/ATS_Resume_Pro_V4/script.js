
"use strict";

// =====================================================
// ATS RESUME PRO
// Developed by Rajkumar
// =====================================================

// 1. CONFIGURATION
const SITE_URL = "http://localhost:3000";

const SUPABASE_URL =
  "https://ybykiakqwdilkekdornd.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_j9uGxTpAYkEak9vOIAGiRQ_S7hJlCd-";

let supabaseClient = null;
let currentUser = null;

let applications = [];
let candidates = [];

let activityChart = null;
let statusChart = null;
let monthlyChart = null;
let candidateChart = null;

const applicationStatuses = [
  "Applied", "Interview", "Offer", "Rejected", "Withdrawn"
];

const candidateStatuses = [
  "New", "Shortlisted", "Interview", "Hired", "Rejected"
];

const $ = id => document.getElementById(id);

// 2. INITIALIZE SUPABASE
if (window.supabase?.createClient) {
  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    }
  );
}

console.log("ATS Resume Pro loaded.");
console.log("Supabase SDK available:", Boolean(window.supabase));
console.log("Supabase client ready:", Boolean(supabaseClient));

// 3. UI HELPERS
function toast(message) {
  const element = $("toast");

  if (!element) {
    alert(message);
    return;
  }

  element.textContent = message;
  element.classList.add("show");

  setTimeout(() => {
    element.classList.remove("show");
  }, 3500);
}

function setAuthMessage(message, error = false) {
  const element = $("authStatus");
  element.textContent = message;
  element.classList.toggle("error", error);
}

function escapeText(value) {
  return String(value ?? "");
}

function showAuthForm(formId) {
  document.querySelectorAll(".auth-form").forEach(form => {
    form.classList.add("hidden");
  });

  $(formId)?.classList.remove("hidden");
  setAuthMessage("");
}

document.querySelectorAll("[data-show]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    showAuthForm(link.dataset.show);
  });
});

// 4. NAVIGATION
function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.add("hidden");
  });

  $(pageId)?.classList.remove("hidden");

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageId
    );
  });

  if (pageId === "analyticsPage") {
    renderAnalytics();
  }

  if (pageId === "dashboardPage") {
    renderDashboard();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.go);
  });
});

// 5. AUTHENTICATION UI
function showApplication(user) {
  if (!user) {
    showAuthentication();
    return;
  }

  currentUser = user;

  $("authSection").classList.add("hidden");
  $("appSection").classList.remove("hidden");

  const name =
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "User";

  $("topUserName").textContent = name;
  $("userAvatar").textContent = name.charAt(0).toUpperCase();
  $("settingsEmail").textContent = user.email || "";

  showPage("dashboardPage");

  // Load only records belonging to the signed-in user.
  loadWorkspaceData();
}

function showAuthentication() {
  currentUser = null;
  applications = [];
  candidates = [];

  destroyCharts();

  $("appSection").classList.add("hidden");
  $("authSection").classList.remove("hidden");

  showAuthForm("loginForm");
}

// 6. REGISTRATION
$("registerForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabaseClient) {
    setAuthMessage("Supabase is not connected.", true);
    return;
  }

  const name = $("registerName").value.trim();
  const email = $("registerEmail").value.trim();
  const password = $("registerPassword").value;

  const button = event.submitter;
  button.disabled = true;
  button.textContent = "Creating account...";

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: SITE_URL
      }
    });

    if (error) throw error;

    if (data.session && data.user) {
      showApplication(data.user);
      toast("Account created successfully.");
    } else {
      $("loginEmail").value = email;
      showAuthForm("loginForm");
      setAuthMessage(
        "Registration successful. Confirm your email before logging in."
      );
    }

  } catch (error) {
    console.error("Registration:", error);
    setAuthMessage(error.message, true);

  } finally {
    button.disabled = false;
    button.textContent = "Create account";
  }
});

// 7. LOGIN
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabaseClient) {
    setAuthMessage("Supabase is not connected.", true);
    return;
  }

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  const button = event.submitter;
  button.disabled = true;
  button.textContent = "Logging in...";

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (error) throw error;

    if (!data.session || !data.user) {
      throw new Error("No authenticated session was returned.");
    }

    showApplication(data.user);
    toast("Welcome to ATS Resume Pro.");

  } catch (error) {
    console.error("Login:", error);
    setAuthMessage(error.message, true);

  } finally {
    button.disabled = false;
    button.textContent = "Log in";
  }
});

// 8. FORGOT PASSWORD
$("forgotForm").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("forgotEmail").value.trim();

  try {
    const { error } =
      await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: SITE_URL
      });

    if (error) throw error;

    setAuthMessage("Password reset email sent. Check your inbox.");

  } catch (error) {
    setAuthMessage(error.message, true);
  }
});

// 9. RESET PASSWORD
$("resetForm").addEventListener("submit", async event => {
  event.preventDefault();

  const password = $("newPassword").value;
  const confirm = $("confirmPassword").value;

  if (password.length < 6) {
    setAuthMessage("Password must be at least 6 characters.", true);
    return;
  }

  if (password !== confirm) {
    setAuthMessage("Passwords do not match.", true);
    return;
  }

  try {
    const { error } = await supabaseClient.auth.updateUser({
      password
    });

    if (error) throw error;

    await supabaseClient.auth.signOut();

    showAuthForm("loginForm");
    setAuthMessage("Password updated. Please log in.");

  } catch (error) {
    setAuthMessage(error.message, true);
  }
});

// 10. LOGOUT
$("logoutBtn").addEventListener("click", async () => {
  if (!supabaseClient) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    toast(error.message);
    return;
  }

  showAuthentication();
  toast("Logged out.");
});

// 11. AUTH INITIALIZATION
async function initializeAuthentication() {
  if (!supabaseClient) {
    showAuthentication();
    setAuthMessage("Supabase SDK could not load. Check your internet connection.", true);
    return;
  }

  const { data: listener } =
    supabaseClient.auth.onAuthStateChange((event, session) => {

      console.log("Auth event:", event);

      if (event === "PASSWORD_RECOVERY") {
        $("authSection").classList.remove("hidden");
        $("appSection").classList.add("hidden");
        showAuthForm("resetForm");
        setAuthMessage("Enter your new password.");
        return;
      }

      if (event === "SIGNED_OUT") {
        showAuthentication();
        return;
      }

      if (session?.user && event === "SIGNED_IN") {
        showApplication(session.user);
      }
    });

  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      showApplication(data.session.user);
    } else {
      showAuthentication();
    }

    // Clean processed authentication parameters from the address bar.
    if (window.location.hash.includes("access_token") ||
        window.location.hash.includes("error_description")) {
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );
    }

  } catch (error) {
    console.error("Authentication initialization:", error);
    showAuthentication();
    setAuthMessage(error.message, true);
  }
}

// 12. LOAD SUPABASE DATA
async function loadWorkspaceData() {
  if (!currentUser) return;

  try {
    const [applicationResult, candidateResult] = await Promise.all([
      supabaseClient
        .from("job_applications")
        .select("*")
        .order("applied_on", { ascending: false }),

      supabaseClient
        .from("candidates")
        .select("*")
        .order("created_at", { ascending: false })
    ]);

    if (applicationResult.error) throw applicationResult.error;
    if (candidateResult.error) throw candidateResult.error;

    applications = applicationResult.data || [];
    candidates = candidateResult.data || [];

    renderDashboard();
    renderApplications();
    renderCandidates();
    renderAnalytics();

    $("lastUpdated").textContent =
      "Updated " + new Date().toLocaleTimeString();

  } catch (error) {
    console.error("Workspace loading:", error);
    toast("Could not load workspace data: " + error.message);
  }
}

// 13. APPLICATION FORM
$("jobDate").value = new Date().toISOString().slice(0, 10);

$("applicationForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser) return;

  const record = {
    user_id: currentUser.id,
    company: $("jobCompany").value.trim(),
    role: $("jobRole").value.trim(),
    applied_on: $("jobDate").value,
    status: $("jobStatus").value,
    notes: $("jobNotes").value.trim()
  };

  if (!record.company || !record.role || !record.applied_on) {
    toast("Complete the required application fields.");
    return;
  }

  const button = event.submitter;
  button.disabled = true;

  try {
    const { error } = await supabaseClient
      .from("job_applications")
      .insert(record);

    if (error) throw error;

    $("applicationForm").reset();
    $("jobDate").value = new Date().toISOString().slice(0, 10);

    await loadWorkspaceData();
    toast("Job application saved.");

  } catch (error) {
    console.error("Application save:", error);
    toast(error.message);

  } finally {
    button.disabled = false;
  }
});

// 14. CANDIDATE FORM
$("candidateForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser) return;

  const record = {
    user_id: currentUser.id,
    candidate_name: $("candidateName").value.trim(),
    email: $("candidateEmail").value.trim(),
    role: $("candidateRole").value.trim(),
    status: $("candidateStatus").value,
    notes: $("candidateNotes").value.trim()
  };

  if (!record.candidate_name || !record.role) {
    toast("Enter candidate name and position.");
    return;
  }

  const button = event.submitter;
  button.disabled = true;

  try {
    const { error } = await supabaseClient
      .from("candidates")
      .insert(record);

    if (error) throw error;

    $("candidateForm").reset();

    await loadWorkspaceData();
    toast("Candidate saved.");

  } catch (error) {
    console.error("Candidate save:", error);
    toast(error.message);

  } finally {
    button.disabled = false;
  }
});

// 15. SAFE TABLE HELPERS
function makeCell(value) {
  const td = document.createElement("td");
  td.textContent = escapeText(value);
  return td;
}

function makeTable(headers, rows) {
  const table = document.createElement("table");
  table.className = "data-table";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  headers.forEach(header => {
    const th = document.createElement("th");
    th.textContent = header;
    headerRow.appendChild(th);
  });

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  rows.forEach(row => tbody.appendChild(row));

  table.appendChild(tbody);
  return table;
}

function emptyMessage(container, message) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = message;
  container.replaceChildren(p);
}

// 16. RENDER APPLICATIONS
function renderApplications() {
  const container = $("applicationsTable");

  if (!applications.length) {
    emptyMessage(container, "No applications yet. Add your first job application above.");
    return;
  }

  const rows = applications.map(record => {
    const tr = document.createElement("tr");

    tr.appendChild(makeCell(record.company));
    tr.appendChild(makeCell(record.role));
    tr.appendChild(makeCell(record.applied_on));

    const statusCell = document.createElement("td");
    const select = document.createElement("select");

    applicationStatuses.forEach(status => {
      const option = document.createElement("option");
      option.value = status;
      option.textContent = status;
      option.selected = record.status === status;
      select.appendChild(option);
    });

    select.addEventListener("change", () => {
      updateApplicationStatus(record.id, select.value);
    });

    statusCell.appendChild(select);
    tr.appendChild(statusCell);

    const actionCell = document.createElement("td");
    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-btn";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => {
      deleteRecord("job_applications", record.id);
    });

    actionCell.appendChild(deleteButton);
    tr.appendChild(actionCell);

    return tr;
  });

  container.replaceChildren(
    makeTable(
      ["Company", "Role", "Applied on", "Status", "Action"],
      rows
    )
  );
}

// 17. RENDER CANDIDATES
function renderCandidates() {
  const container = $("candidatesTable");

  if (!candidates.length) {
    emptyMessage(container, "No candidates yet. Add your first candidate above.");
    return;
  }

  const rows = candidates.map(record => {
    const tr = document.createElement("tr");

    tr.appendChild(makeCell(record.candidate_name));
    tr.appendChild(makeCell(record.email));
    tr.appendChild(makeCell(record.role));

    const statusCell = document.createElement("td");
    const select = document.createElement("select");

    candidateStatuses.forEach(status => {
      const option = document.createElement("option");
      option.value = status;
      option.textContent = status;
      option.selected = record.status === status;
      select.appendChild(option);
    });

    select.addEventListener("change", () => {
      updateCandidateStatus(record.id, select.value);
    });

    statusCell.appendChild(select);
    tr.appendChild(statusCell);

    const actionCell = document.createElement("td");
    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-btn";
    deleteButton.textContent = "Delete";

    deleteButton.addEventListener("click", () => {
      deleteRecord("candidates", record.id);
    });

    actionCell.appendChild(deleteButton);
    tr.appendChild(actionCell);

    return tr;
  });

  container.replaceChildren(
    makeTable(
      ["Candidate", "Email", "Position", "Stage", "Action"],
      rows
    )
  );
}

// 18. UPDATE AND DELETE
async function updateApplicationStatus(id, status) {
  try {
    const { error } = await supabaseClient
      .from("job_applications")
      .update({ status })
      .eq("id", id);

    if (error) throw error;

    await loadWorkspaceData();
    toast("Application status updated.");

  } catch (error) {
    toast(error.message);
  }
}

async function updateCandidateStatus(id, status) {
  try {
    const { error } = await supabaseClient
      .from("candidates")
      .update({ status })
      .eq("id", id);

    if (error) throw error;

    await loadWorkspaceData();
    toast("Candidate stage updated.");

  } catch (error) {
    toast(error.message);
  }
}

async function deleteRecord(table, id) {
  if (!confirm("Are you sure you want to delete this record?")) return;

  try {
    const { error } = await supabaseClient
      .from(table)
      .delete()
      .eq("id", id);

    if (error) throw error;

    await loadWorkspaceData();
    toast("Record deleted.");

  } catch (error) {
    console.error("Delete:", error);
    toast(error.message);
  }
}

$("refreshApplications").addEventListener("click", loadWorkspaceData);
$("refreshCandidates").addEventListener("click", loadWorkspaceData);

// 19. CHART HELPERS
function destroyCharts() {
  [activityChart, statusChart, monthlyChart, candidateChart]
    .forEach(chart => {
      if (chart) chart.destroy();
    });

  activityChart = null;
  statusChart = null;
  monthlyChart = null;
  candidateChart = null;
}

function chartColors() {
  return [
    "#7185ff",
    "#38d5bd",
    "#f2b96d",
    "#ed7e9c",
    "#a78bfa",
    "#62a8e8"
  ];
}

function createChart(canvasId, type, labels, values, title) {
  const canvas = $(canvasId);

  if (!canvas || !window.Chart) return null;

  return new Chart(canvas, {
    type,
    data: {
      labels,
      datasets: [{
        label: title,
        data: values,
        backgroundColor: chartColors(),
        borderColor: "#7185ff",
        borderWidth: type === "line" ? 2 : 1,
        tension: 0.35,
        fill: type === "line" ? true : false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: type === "doughnut",
          labels: { color: "#b8c5da", padding: 15 }
        }
      },
      scales: type === "doughnut" ? {} : {
        x: {
          ticks: { color: "#a2b0c7" },
          grid: { color: "#ffffff0c" }
        },
        y: {
          beginAtZero: true,
          ticks: { color: "#a2b0c7", precision: 0 },
          grid: { color: "#ffffff0c" }
        }
      }
    }
  });
}

// 20. APPLICATION STATUS COUNTS
function countApplicationStatus(status) {
  return applications.filter(item => item.status === status).length;
}

function countCandidateStatus(status) {
  return candidates.filter(item => item.status === status).length;
}

// 21. DASHBOARD
function renderDashboard() {
  $("metricApplied").textContent = applications.length;
  $("metricInterviews").textContent = countApplicationStatus("Interview");
  $("metricOffers").textContent = countApplicationStatus("Offer");
  $("metricCandidates").textContent = candidates.length;

  renderRecentApplications();
  renderTips();
  renderDashboardCharts();
}

function renderRecentApplications() {
  const container = $("recentApplications");

  const recent = applications.slice(0, 5);

  if (!recent.length) {
    emptyMessage(container, "Your recent applications will appear here.");
    return;
  }

  const rows = recent.map(record => {
    const tr = document.createElement("tr");
    tr.appendChild(makeCell(record.company));
    tr.appendChild(makeCell(record.role));
    tr.appendChild(makeCell(record.status));
    return tr;
  });

  container.replaceChildren(
    makeTable(["Company", "Role", "Status"], rows)
  );
}

function renderDashboardCharts() {
  if (!window.Chart) return;

  if (activityChart) activityChart.destroy();
  if (statusChart) statusChart.destroy();

  const lastSevenDays = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    lastSevenDays.push(date.toISOString().slice(0, 10));
  }

  const dailyCounts = lastSevenDays.map(date =>
    applications.filter(item => item.applied_on === date).length
  );

  activityChart = createChart(
    "activityChart",
    "line",
    lastSevenDays.map(date =>
      new Date(date + "T00:00:00").toLocaleDateString(
        undefined,
        { weekday: "short" }
      )
    ),
    dailyCounts,
    "Applications"
  );

  const statuses = ["Applied", "Interview", "Offer", "Rejected", "Withdrawn"];

  statusChart = createChart(
    "statusChart",
    "doughnut",
    statuses,
    statuses.map(countApplicationStatus),
    "Application status"
  );

  $("statusLegend").replaceChildren();

  statuses.forEach((status, index) => {
    const item = document.createElement("span");
    item.className = "legend-item";

    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.background = chartColors()[index];

    item.append(dot, document.createTextNode(
      `${status}: ${countApplicationStatus(status)}`
    ));

    $("statusLegend").appendChild(item);
  });
}

// 22. ANALYTICS
function renderAnalytics() {
  const total = applications.length;
  const interviews = countApplicationStatus("Interview");
  const offers = countApplicationStatus("Offer");

  $("analyticsApplied").textContent = total;

  $("interviewRate").textContent = total
    ? Math.round((interviews / total) * 100) + "%"
    : "0%";

  $("offerRate").textContent = total
    ? Math.round((offers / total) * 100) + "%"
    : "0%";

  $("activeCandidates").textContent =
    candidates.filter(item =>
      !["Hired", "Rejected"].includes(item.status)
    ).length;

  if (!window.Chart) return;

  if (monthlyChart) monthlyChart.destroy();
  if (candidateChart) candidateChart.destroy();

  const monthLabels = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);

    monthLabels.push({
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleDateString(undefined, { month: "short" })
    });
  }

  monthlyChart = createChart(
    "monthlyChart",
    "bar",
    monthLabels.map(item => item.label),
    monthLabels.map(item =>
      applications.filter(app =>
        app.applied_on?.startsWith(item.key)
      ).length
    ),
    "Applications per month"
  );

  const pipeline = [
    "New", "Shortlisted", "Interview", "Hired", "Rejected"
  ];

  candidateChart = createChart(
    "candidateChart",
    "bar",
    pipeline,
    pipeline.map(countCandidateStatus),
    "Candidate pipeline"
  );

  renderRecommendations();
}

// 23. IMPROVEMENT RECOMMENDATIONS
function renderRecommendations() {
  const container = $("analyticsRecommendations");
  container.replaceChildren();

  const recommendations = [];

  const total = applications.length;
  const interviews = countApplicationStatus("Interview");
  const offers = countApplicationStatus("Offer");
  const rejected = countApplicationStatus("Rejected");

  if (total === 0) {
    recommendations.push([
      "Start tracking applications",
      "Record each job application to understand your application activity and outcomes."
    ]);
  } else {
    if (interviews === 0) {
      recommendations.push([
        "Improve interview conversion",
        "Review whether your resume highlights the skills and experience requested in your target roles."
      ]);
    }

    if (rejected > 0) {
      recommendations.push([
        "Review unsuccessful applications",
        "Compare rejected roles with your resume and identify recurring skill or experience gaps."
      ]);
    }

    if (offers === 0 && interviews > 0) {
      recommendations.push([
        "Prepare for interviews",
        "Practice role-specific questions and prepare examples of measurable achievements."
      ]);
    }

    if (total >= 5 && interviews / total < 0.15) {
      recommendations.push([
        "Review job targeting",
        "Check that the roles you apply for match your experience and core skills."
      ]);
    }

    if (!recommendations.length) {
      recommendations.push([
        "Maintain your progress",
        "Keep tracking outcomes and tailor your resume to relevant opportunities."
      ]);
    }
  }

  if (!candidates.length) {
    recommendations.push([
      "Build your recruiter pipeline",
      "Add candidate records to track recruitment stages and activity."
    ]);
  } else if (countCandidateStatus("New") > 0) {
    recommendations.push([
      "Review new candidates",
      "Evaluate new candidate records and update their recruitment stage when appropriate."
    ]);
  }

  recommendations.forEach(([title, description]) => {
    const item = document.createElement("div");
    item.className = "recommendation";

    const heading = document.createElement("strong");
    heading.textContent = title;

    const paragraph = document.createElement("p");
    paragraph.textContent = description;

    item.append(heading, paragraph);
    container.appendChild(item);
  });
}

function renderTips() {
  const tips = [
    "Use measurable achievements instead of only listing responsibilities.",
    "Tailor your skills section to each relevant job description.",
    "Use clear section headings and consistent formatting.",
    "Include relevant projects and practical experience.",
    "Proofread contact information and spelling before applying."
  ];

  const list = $("dashboardTips");
  list.replaceChildren();

  tips.forEach(tip => {
    const li = document.createElement("li");
    li.textContent = tip;
    list.appendChild(li);
  });
}

// 24. RESUME ANALYZER
$("analyzeBtn").addEventListener("click", () => {
  const text = $("analyzerText").value.trim();
  const result = $("analysisResult");

  if (!text) {
    toast("Paste your resume text first.");
    return;
  }

  const words = text.split(/\s+/).filter(Boolean);
  const lower = text.toLowerCase();

  const checks = [
    ["Contact information", /@/.test(text)],
    ["Professional summary", /summary|profile|objective/.test(lower)],
    ["Experience", /experience|employment|work history/.test(lower)],
    ["Education", /education|university|college/.test(lower)],
    ["Skills", /skills|technical skills/.test(lower)],
    ["Projects", /projects|portfolio/.test(lower)]
  ];

  const missing = checks.filter(item => !item[1]).map(item => item[0]);
  const found = checks.length - missing.length;

  result.replaceChildren();

  const heading = document.createElement("h3");
  heading.textContent = "Resume content review";
  result.appendChild(heading);

  const summary = document.createElement("p");
  summary.textContent =
    `Approximate word count: ${words.length}. Common sections detected: ${found} of ${checks.length}.`;

  result.appendChild(summary);

  const list = document.createElement("ul");

  missing.forEach(section => {
    const li = document.createElement("li");
    li.textContent = `Consider adding or reviewing: ${section}`;
    list.appendChild(li);
  });

  if (!missing.length) {
    const li = document.createElement("li");
    li.textContent = "All common sections were detected. Review relevance and clarity.";
    list.appendChild(li);
  }

  result.appendChild(list);

  const note = document.createElement("p");
  note.textContent =
    "This is a basic text-based review, not a validated ATS score or guarantee of hiring success.";

  result.appendChild(note);
  result.classList.remove("hidden");
});

// 25. RESUME BUILDER
const resumeFields = [
  "resumeName", "resumeRole", "resumeEmail", "resumePhone",
  "resumeSummary", "resumeSkills", "resumeExperience", "resumeEducation"
];

function resumeKey() {
  return `ats_resume_${currentUser?.id || "guest"}`;
}

function updateResumePreview() {
  const get = id => $(id).value.trim();

  $("previewName").textContent = get("resumeName") || "Your Name";
  $("previewRole").textContent = get("resumeRole") || "Professional Title";
  $("previewContact").textContent =
    [get("resumeEmail"), get("resumePhone")].filter(Boolean).join(" | ") ||
    "Email | Phone";

  $("previewSummary").textContent = get("resumeSummary") || "Your summary.";
  $("previewSkills").textContent = get("resumeSkills") || "Your skills.";
  $("previewExperience").textContent = get("resumeExperience") || "Your experience.";
  $("previewEducation").textContent = get("resumeEducation") || "Your education.";
}

resumeFields.forEach(id => {
  $(id).addEventListener("input", updateResumePreview);
});

function saveResume() {
  const draft = {};

  resumeFields.forEach(id => {
    draft[id] = $(id).value;
  });

  localStorage.setItem(resumeKey(), JSON.stringify(draft));
}

function loadResume() {
  try {
    const draft = JSON.parse(localStorage.getItem(resumeKey()) || "{}");

    resumeFields.forEach(id => {
      if (typeof draft[id] === "string") {
        $(id).value = draft[id];
      }
    });

  } catch (error) {
    console.error("Resume draft:", error);
  }

  updateResumePreview();
}

$("saveResumeBtn").addEventListener("click", () => {
  saveResume();
  toast("Resume draft saved in this browser.");
});

$("downloadResumeBtn").addEventListener("click", () => {
  updateResumePreview();

  if (!$("resumeName").value.trim()) {
    toast("Enter your name before printing.");
    return;
  }

  saveResume();
  window.print();
});

// 26. JOB DESCRIPTION MATCHER
function extractKeywords(text) {
  const stopWords = new Set([
    "the", "and", "for", "with", "that", "this", "from",
    "are", "was", "were", "you", "your", "our", "have",
    "has", "will", "can", "could", "should", "about",
    "into", "their", "they", "then", "than", "also",
    "such", "work", "working", "years", "year", "using",
    "use", "required", "preferred"
  ]);

  return [...new Set(
    text.toLowerCase()
      .replace(/[^a-z0-9+#.\s-]/g, " ")
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word))
  )];
}

$("matchBtn").addEventListener("click", () => {
  const resume = $("matchResume").value.trim().toLowerCase();
  const job = $("jobDescription").value.trim().toLowerCase();

  if (!resume || !job) {
    toast("Enter both resume and job description.");
    return;
  }

  const keywords = extractKeywords(job);
  const matched = keywords.filter(word => resume.includes(word));
  const missing = keywords.filter(word => !resume.includes(word));

  const score = keywords.length
    ? Math.round(matched.length / keywords.length * 100)
    : 0;

  const result = $("matchResult");
  result.replaceChildren();

  const heading = document.createElement("h3");
  heading.textContent = `Keyword overlap: ${score}%`;
  result.appendChild(heading);

  const matchedText = document.createElement("p");
  matchedText.textContent = "Matched: " + (matched.join(", ") || "None");
  result.appendChild(matchedText);

  const missingText = document.createElement("p");
  missingText.textContent = "Potentially missing: " + (missing.join(", ") || "None");
  result.appendChild(missingText);

  const note = document.createElement("p");
  note.textContent =
    "This is a simple keyword overlap estimate, not an official ATS compatibility score.";
  result.appendChild(note);

  result.classList.remove("hidden");
});

// 27. START APP
initializeAuthentication();
