const pipelineStages = ["初筛", "推荐", "面试", "Offer", "入职"];

const state = {
  dashboard: null,
  candidates: [],
  clients: [],
  jobs: [],
  applications: [],
  reminders: [],
  candidateFilters: { q: "", city: "", status: "" },
  jobFilters: { q: "", city: "", status: "" },
  reminderFilters: { owner: "", days: "3" },
};

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

function showToast(message) {
  const existing = document.querySelector(".toast");
  if (existing) {
    existing.remove();
  }

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 2200);
}

function toQueryString(payload) {
  const searchParams = new URLSearchParams();
  Object.entries(payload).forEach(([key, value]) => {
    if (String(value || "").trim()) {
      searchParams.set(key, String(value).trim());
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

function renderDashboard() {
  const metricsGrid = document.getElementById("metricsGrid");
  const stageGrid = document.getElementById("stageGrid");
  const heroFocus = document.getElementById("heroFocus");
  const heroSubline = document.getElementById("heroSubline");

  const metricConfig = [
    { label: "候选人总量", value: state.dashboard.metrics.candidates },
    { label: "合作客户", value: state.dashboard.metrics.clients },
    { label: "在招职位", value: state.dashboard.metrics.jobs },
    { label: "流程推进中", value: state.dashboard.metrics.activeApplications },
    { label: "待跟进提醒", value: state.dashboard.metrics.reminders },
  ];

  metricsGrid.innerHTML = metricConfig
    .map(
      (item) => `
        <article class="metric-card">
          <span>${item.label}</span>
          <strong>${item.value}</strong>
        </article>
      `,
    )
    .join("");

  stageGrid.innerHTML = state.dashboard.stageStats
    .map(
      (item) => `
        <article class="stage-card">
          <span>${item.stage}</span>
          <strong>${item.total}</strong>
        </article>
      `,
    )
    .join("");

  const latest = state.dashboard.recentActivities[0];
  if (latest) {
    heroFocus.textContent = `${latest.candidateName} - ${latest.jobTitle}`;
    heroSubline.textContent = `${latest.clientCompany} · 当前阶段：${latest.stage} · 最近跟进：${latest.lastFollowUp}`;
  } else {
    heroFocus.textContent = "暂无流程推进记录";
    heroSubline.textContent = "你可以从下方新建职位与流程";
  }
}

function renderReminders() {
  const container = document.getElementById("reminderList");
  if (!state.reminders.length) {
    container.innerHTML = `<div class="empty-state">当前没有超期未跟进的流程记录。</div>`;
    return;
  }

  container.innerHTML = state.reminders
    .map(
      (item) => `
        <article class="info-card">
          <div class="card-topline">
            <strong>${item.candidateName}</strong>
            <span class="pill warning">超期 ${item.overdueDays} 天</span>
          </div>
          <p class="candidate-title">${item.jobTitle} · ${item.clientCompany}</p>
          <p class="reminder-meta">负责人：${item.owner} · 当前阶段：${item.stage}</p>
          <p class="candidate-summary">${item.note || "暂无跟进备注"}</p>
        </article>
      `,
    )
    .join("");
}

function renderCandidates() {
  const template = document.getElementById("candidateCardTemplate");
  const list = document.getElementById("candidateList");
  list.innerHTML = "";

  if (!state.candidates.length) {
    list.innerHTML = `<div class="empty-state">没有匹配的候选人，请调整筛选条件。</div>`;
    return;
  }

  state.candidates.forEach((candidate) => {
    const fragment = template.content.cloneNode(true);
    fragment.querySelector(".candidate-name").textContent = candidate.name;
    fragment.querySelector(".status-pill").textContent = candidate.status;
    fragment.querySelector(".candidate-title").textContent = candidate.title;
    fragment.querySelector(".candidate-meta").textContent = `${candidate.city} · ${candidate.experience} 年经验 · ${candidate.salaryExpected}`;
    fragment.querySelector(".candidate-skills").textContent = `技能：${candidate.skills.join(" / ") || "未填写"}`;
    fragment.querySelector(".candidate-summary").textContent = candidate.summary || "暂无简介";
    list.appendChild(fragment);
  });
}

function renderClients() {
  const tbody = document.getElementById("clientTable");
  tbody.innerHTML = state.clients
    .map(
      (client) => `
        <tr>
          <td>${client.company}</td>
          <td>${client.contact || "-"}</td>
          <td>${client.industry || "-"}</td>
          <td>${client.level || "-"}</td>
          <td>${client.activeJobs}</td>
          <td>${client.remark || "-"}</td>
        </tr>
      `,
    )
    .join("");
}

function renderJobs() {
  const list = document.getElementById("jobList");
  if (!state.jobs.length) {
    list.innerHTML = `<div class="empty-state">没有匹配的职位，请调整筛选条件。</div>`;
    return;
  }

  list.innerHTML = state.jobs
    .map(
      (job) => `
        <article class="info-card">
          <div class="card-topline">
            <strong>${job.title}</strong>
            <span class="pill">${job.urgency}</span>
          </div>
          <p>${job.clientCompany}</p>
          <p class="candidate-meta">${job.city} · ${job.salaryRange} · ${job.status}</p>
          <p class="candidate-summary">${job.requirement || "暂无职位要求"}</p>
        </article>
      `,
    )
    .join("");
}

function renderSelectors() {
  const clientOptions = state.clients
    .map((client) => `<option value="${client.id}">${client.company}</option>`)
    .join("");
  document.getElementById("jobClientSelect").innerHTML = `<option value="">选择客户</option>${clientOptions}`;

  const candidateOptions = state.candidates
    .map((candidate) => `<option value="${candidate.id}">${candidate.name} - ${candidate.title}</option>`)
    .join("");
  document.getElementById("applicationCandidateSelect").innerHTML =
    `<option value="">选择候选人</option>${candidateOptions}`;

  const jobOptions = state.jobs.map((job) => `<option value="${job.id}">${job.title} / ${job.clientCompany}</option>`).join("");
  document.getElementById("applicationJobSelect").innerHTML = `<option value="">选择职位</option>${jobOptions}`;

  document.getElementById("applicationStageSelect").innerHTML = pipelineStages
    .map((stage) => `<option value="${stage}">${stage}</option>`)
    .join("");
}

function renderPipeline() {
  const board = document.getElementById("pipelineBoard");
  board.innerHTML = "";

  pipelineStages.forEach((stage) => {
    const column = document.createElement("div");
    column.className = "pipeline-column";
    const items = state.applications.filter((item) => item.stage === stage);

    column.innerHTML = `<h4>${stage} (${items.length})</h4>`;

    if (!items.length) {
      column.innerHTML += `<div class="empty-state">暂无记录</div>`;
    }

    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = "pipeline-item";
      card.innerHTML = `
        <strong>${item.candidateName}</strong>
        <p>${item.jobTitle} · ${item.clientCompany}</p>
        <small>负责人：${item.owner} · 最近跟进：${item.lastFollowUp}</small>
        <small>${item.note || "暂无备注"}</small>
      `;

      const selector = document.createElement("select");
      selector.innerHTML = pipelineStages
        .map((option) => `<option value="${option}" ${option === item.stage ? "selected" : ""}>${option}</option>`)
        .join("");
      selector.addEventListener("change", async (event) => {
        try {
          await request(`/api/applications/${item.id}`, {
            method: "PATCH",
            body: JSON.stringify({ stage: event.target.value }),
          });
          await loadData();
          showToast("流程阶段已更新");
        } catch (error) {
          showToast(error.message);
        }
      });

      card.appendChild(selector);
      column.appendChild(card);
    });

    board.appendChild(column);
  });
}

function registerForm(id, handler) {
  const form = document.getElementById(id);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    try {
      await handler(payload);
      form.reset();
      await loadData();
    } catch (error) {
      showToast(error.message);
    }
  });
}

function setupForms() {
  registerForm("candidateForm", async (payload) => {
    payload.skills = String(payload.skills || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    await request("/api/candidates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast("候选人已新增");
  });

  registerForm("clientForm", async (payload) => {
    await request("/api/clients", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast("客户已新增");
  });

  registerForm("jobForm", async (payload) => {
    await request("/api/jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast("职位已新增");
  });

  registerForm("applicationForm", async (payload) => {
    await request("/api/applications", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showToast("流程记录已新增");
  });
}

function setupFilters() {
  document.getElementById("candidateFilterForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    state.candidateFilters = Object.fromEntries(new FormData(event.currentTarget).entries());
    await loadCandidates();
    renderCandidates();
    renderSelectors();
  });

  document.getElementById("jobFilterForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    state.jobFilters = Object.fromEntries(new FormData(event.currentTarget).entries());
    await loadJobs();
    renderJobs();
    renderSelectors();
  });

  document.getElementById("reminderFilterForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    state.reminderFilters = Object.fromEntries(new FormData(event.currentTarget).entries());
    await loadReminders();
    renderReminders();
  });
}

async function loadCandidates() {
  state.candidates = await request(`/api/candidates${toQueryString(state.candidateFilters)}`);
}

async function loadJobs() {
  state.jobs = await request(`/api/jobs${toQueryString(state.jobFilters)}`);
}

async function loadReminders() {
  state.reminders = await request(`/api/reminders${toQueryString(state.reminderFilters)}`);
}

async function exportData() {
  const data = await request("/api/export");
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `headhunter-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("数据已导出");
}

async function loadData() {
  const [dashboard, clients, applications] = await Promise.all([
    request("/api/dashboard"),
    request("/api/clients"),
    request("/api/applications"),
  ]);

  state.dashboard = dashboard;
  state.clients = clients;
  state.applications = applications;

  await Promise.all([loadCandidates(), loadJobs(), loadReminders()]);

  renderDashboard();
  renderReminders();
  renderCandidates();
  renderClients();
  renderJobs();
  renderSelectors();
  renderPipeline();
}

document.getElementById("exportButton").addEventListener("click", () => {
  exportData().catch((error) => showToast(error.message));
});

setupForms();
setupFilters();
loadData().catch((error) => showToast(error.message));
