const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "database.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

const pipelineStages = ["初筛", "推荐", "面试", "Offer", "入职"];
const staleFollowUpDays = 3;

const seedDatabase = {
  candidates: [
    {
      id: "cand-1001",
      name: "李晨",
      title: "高级前端工程师",
      phone: "13800000001",
      email: "lichen@example.com",
      experience: 7,
      salaryExpected: "35K/月",
      city: "上海",
      skills: ["React", "TypeScript", "团队协作"],
      status: "可推荐",
      summary: "负责过中后台与招聘系统建设，擅长业务抽象与体验优化。",
      updatedAt: "2026-03-22",
    },
    {
      id: "cand-1002",
      name: "王敏",
      title: "Java 技术经理",
      phone: "13800000002",
      email: "wangmin@example.com",
      experience: 10,
      salaryExpected: "50K/月",
      city: "深圳",
      skills: ["Java", "Spring Cloud", "架构设计"],
      status: "面试中",
      summary: "带过 20 人研发团队，具备从 0 到 1 搭建交付能力。",
      updatedAt: "2026-03-21",
    },
    {
      id: "cand-1003",
      name: "赵婷",
      title: "产品总监",
      phone: "13800000003",
      email: "zhaoting@example.com",
      experience: 12,
      salaryExpected: "60K/月",
      city: "北京",
      skills: ["B2B 产品", "商业化", "跨部门推进"],
      status: "储备中",
      summary: "熟悉企业服务赛道，擅长复杂流程产品设计与商业闭环。",
      updatedAt: "2026-03-20",
    },
  ],
  clients: [
    {
      id: "client-2001",
      company: "星云科技",
      contact: "陈总",
      phone: "13900000001",
      industry: "企业服务",
      level: "A",
      activeJobs: 2,
      remark: "重点客户，反馈速度快。",
    },
    {
      id: "client-2002",
      company: "海岳智能",
      contact: "刘经理",
      phone: "13900000002",
      industry: "AI",
      level: "B",
      activeJobs: 1,
      remark: "今年新增合作，需求偏高端。",
    },
  ],
  jobs: [
    {
      id: "job-3001",
      title: "前端负责人",
      clientId: "client-2001",
      department: "研发中心",
      city: "上海",
      salaryRange: "45K-60K",
      urgency: "高",
      status: "进行中",
      requirement: "8 年以上前端经验，有团队管理背景。",
      createdAt: "2026-03-18",
    },
    {
      id: "job-3002",
      title: "AI 产品专家",
      clientId: "client-2002",
      department: "产品部",
      city: "深圳",
      salaryRange: "40K-55K",
      urgency: "中",
      status: "寻访中",
      requirement: "熟悉大模型产品化和商业化落地。",
      createdAt: "2026-03-19",
    },
  ],
  applications: [
    {
      id: "app-4001",
      candidateId: "cand-1001",
      jobId: "job-3001",
      stage: "推荐",
      owner: "顾问A",
      lastFollowUp: "2026-03-22",
      note: "客户已确认简历，等待一面安排。",
    },
    {
      id: "app-4002",
      candidateId: "cand-1002",
      jobId: "job-3001",
      stage: "面试",
      owner: "顾问B",
      lastFollowUp: "2026-03-21",
      note: "二面通过，薪资沟通中。",
    },
    {
      id: "app-4003",
      candidateId: "cand-1003",
      jobId: "job-3002",
      stage: "初筛",
      owner: "顾问A",
      lastFollowUp: "2026-03-20",
      note: "候选人有兴趣，待补充项目案例。",
    },
  ],
};

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(seedDatabase, null, 2));
  }
}

function readDatabase() {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeDatabase(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1e6) {
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!data) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(data));
      } catch (error) {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function generateId(prefix) {
  return `${prefix}-${Date.now()}`;
}

function daysBetween(dateString, now = new Date()) {
  const target = new Date(dateString);
  const diff = now.getTime() - target.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

function enrichApplications(database) {
  const candidateMap = new Map(database.candidates.map((item) => [item.id, item]));
  const jobMap = new Map(database.jobs.map((item) => [item.id, item]));
  const clientMap = new Map(database.clients.map((item) => [item.id, item]));

  return database.applications.map((item) => {
    const candidate = candidateMap.get(item.candidateId);
    const job = jobMap.get(item.jobId);
    const client = job ? clientMap.get(job.clientId) : null;

    return {
      ...item,
      candidateName: candidate ? candidate.name : "未知候选人",
      candidateTitle: candidate ? candidate.title : "",
      jobTitle: job ? job.title : "未知职位",
      clientCompany: client ? client.company : "未知客户",
    };
  });
}

function collectDashboard(database) {
  const applications = enrichApplications(database);
  const reminders = applications.filter((item) => daysBetween(item.lastFollowUp) >= staleFollowUpDays);
  const stageStats = pipelineStages.map((stage) => ({
    stage,
    total: applications.filter((item) => item.stage === stage).length,
  }));

  const recentActivities = [...applications]
    .sort((a, b) => String(b.lastFollowUp).localeCompare(String(a.lastFollowUp)))
    .slice(0, 5);

  return {
    metrics: {
      candidates: database.candidates.length,
      clients: database.clients.length,
      jobs: database.jobs.length,
      activeApplications: database.applications.length,
      reminders: reminders.length,
    },
    stageStats,
    recentActivities,
    reminders: reminders.slice(0, 5).map((item) => ({
      ...item,
      overdueDays: daysBetween(item.lastFollowUp),
    })),
    pipelineStages,
  };
}

function validateApplication(database, payload) {
  const candidateExists = database.candidates.some((item) => item.id === payload.candidateId);
  const jobExists = database.jobs.some((item) => item.id === payload.jobId);
  if (!candidateExists) {
    return "候选人不存在";
  }
  if (!jobExists) {
    return "职位不存在";
  }
  if (!pipelineStages.includes(payload.stage)) {
    return "流程阶段无效";
  }
  return null;
}

function includesText(value, keyword) {
  return String(value || "").toLowerCase().includes(String(keyword || "").toLowerCase());
}

function filterCandidates(list, searchParams) {
  const keyword = searchParams.get("q") || "";
  const city = searchParams.get("city") || "";
  const status = searchParams.get("status") || "";

  return list.filter((item) => {
    const matchesKeyword =
      !keyword ||
      includesText(item.name, keyword) ||
      includesText(item.title, keyword) ||
      item.skills.some((skill) => includesText(skill, keyword));
    const matchesCity = !city || item.city === city;
    const matchesStatus = !status || item.status === status;
    return matchesKeyword && matchesCity && matchesStatus;
  });
}

function filterJobs(list, searchParams) {
  const keyword = searchParams.get("q") || "";
  const city = searchParams.get("city") || "";
  const status = searchParams.get("status") || "";
  const clientId = searchParams.get("clientId") || "";

  return list.filter((item) => {
    const matchesKeyword =
      !keyword ||
      includesText(item.title, keyword) ||
      includesText(item.requirement, keyword) ||
      includesText(item.clientCompany, keyword);
    const matchesCity = !city || item.city === city;
    const matchesStatus = !status || item.status === status;
    const matchesClient = !clientId || item.clientId === clientId;
    return matchesKeyword && matchesCity && matchesStatus && matchesClient;
  });
}

function collectReminders(database, searchParams) {
  const owner = searchParams.get("owner") || "";
  const days = Number(searchParams.get("days") || staleFollowUpDays);

  return enrichApplications(database)
    .map((item) => ({
      ...item,
      overdueDays: daysBetween(item.lastFollowUp),
    }))
    .filter((item) => item.overdueDays >= days && (!owner || item.owner === owner))
    .sort((a, b) => b.overdueDays - a.overdueDays);
}

function handleApi(req, res, pathname, searchParams) {
  const database = readDatabase();

  if (req.method === "GET" && pathname === "/api/dashboard") {
    sendJson(res, 200, collectDashboard(database));
    return true;
  }

  if (req.method === "GET" && pathname === "/api/candidates") {
    sendJson(res, 200, filterCandidates(database.candidates, searchParams));
    return true;
  }

  if (req.method === "POST" && pathname === "/api/candidates") {
    parseBody(req)
      .then((payload) => {
        const candidate = {
          id: generateId("cand"),
          name: payload.name || "未命名候选人",
          title: payload.title || "",
          phone: payload.phone || "",
          email: payload.email || "",
          experience: Number(payload.experience || 0),
          salaryExpected: payload.salaryExpected || "",
          city: payload.city || "",
          skills: Array.isArray(payload.skills) ? payload.skills : [],
          status: payload.status || "储备中",
          summary: payload.summary || "",
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        database.candidates.unshift(candidate);
        writeDatabase(database);
        sendJson(res, 201, candidate);
      })
      .catch((error) => sendJson(res, 400, { error: error.message }));
    return true;
  }

  if (req.method === "GET" && pathname === "/api/clients") {
    sendJson(res, 200, database.clients);
    return true;
  }

  if (req.method === "POST" && pathname === "/api/clients") {
    parseBody(req)
      .then((payload) => {
        const client = {
          id: generateId("client"),
          company: payload.company || "未命名客户",
          contact: payload.contact || "",
          phone: payload.phone || "",
          industry: payload.industry || "",
          level: payload.level || "B",
          activeJobs: Number(payload.activeJobs || 0),
          remark: payload.remark || "",
        };
        database.clients.unshift(client);
        writeDatabase(database);
        sendJson(res, 201, client);
      })
      .catch((error) => sendJson(res, 400, { error: error.message }));
    return true;
  }

  if (req.method === "GET" && pathname === "/api/jobs") {
    const jobs = database.jobs.map((job) => ({
      ...job,
      clientCompany: database.clients.find((client) => client.id === job.clientId)?.company || "未知客户",
    }));
    sendJson(res, 200, filterJobs(jobs, searchParams));
    return true;
  }

  if (req.method === "POST" && pathname === "/api/jobs") {
    parseBody(req)
      .then((payload) => {
        const clientExists = database.clients.some((item) => item.id === payload.clientId);
        if (!clientExists) {
          sendJson(res, 400, { error: "客户不存在" });
          return;
        }

        const job = {
          id: generateId("job"),
          title: payload.title || "未命名职位",
          clientId: payload.clientId,
          department: payload.department || "",
          city: payload.city || "",
          salaryRange: payload.salaryRange || "",
          urgency: payload.urgency || "中",
          status: payload.status || "进行中",
          requirement: payload.requirement || "",
          createdAt: new Date().toISOString().slice(0, 10),
        };
        database.jobs.unshift(job);
        writeDatabase(database);
        sendJson(res, 201, job);
      })
      .catch((error) => sendJson(res, 400, { error: error.message }));
    return true;
  }

  if (req.method === "GET" && pathname === "/api/applications") {
    sendJson(res, 200, enrichApplications(database));
    return true;
  }

  if (req.method === "GET" && pathname === "/api/reminders") {
    sendJson(res, 200, collectReminders(database, searchParams));
    return true;
  }

  if (req.method === "GET" && pathname === "/api/export") {
    sendJson(res, 200, {
      exportedAt: new Date().toISOString(),
      dashboard: collectDashboard(database),
      candidates: database.candidates,
      clients: database.clients,
      jobs: database.jobs.map((job) => ({
        ...job,
        clientCompany: database.clients.find((client) => client.id === job.clientId)?.company || "未知客户",
      })),
      applications: enrichApplications(database),
    });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/applications") {
    parseBody(req)
      .then((payload) => {
        const error = validateApplication(database, payload);
        if (error) {
          sendJson(res, 400, { error });
          return;
        }

        const application = {
          id: generateId("app"),
          candidateId: payload.candidateId,
          jobId: payload.jobId,
          stage: payload.stage,
          owner: payload.owner || "未分配",
          lastFollowUp: new Date().toISOString().slice(0, 10),
          note: payload.note || "",
        };
        database.applications.unshift(application);
        writeDatabase(database);
        sendJson(res, 201, application);
      })
      .catch((error) => sendJson(res, 400, { error: error.message }));
    return true;
  }

  if (req.method === "PATCH" && pathname.startsWith("/api/applications/")) {
    const id = pathname.split("/").pop();
    parseBody(req)
      .then((payload) => {
        if (!pipelineStages.includes(payload.stage)) {
          sendJson(res, 400, { error: "流程阶段无效" });
          return;
        }

        const item = database.applications.find((application) => application.id === id);
        if (!item) {
          sendJson(res, 404, { error: "流程记录不存在" });
          return;
        }

        item.stage = payload.stage;
        item.lastFollowUp = new Date().toISOString().slice(0, 10);
        if (typeof payload.note === "string") {
          item.note = payload.note;
        }
        writeDatabase(database);
        sendJson(res, 200, item);
      })
      .catch((error) => sendJson(res, 400, { error: error.message }));
    return true;
  }

  return false;
}

function safeJoin(base, target) {
  const targetPath = target === "/" ? "/index.html" : target;
  const resolved = path.join(base, path.normalize(targetPath));
  if (!resolved.startsWith(base)) {
    return null;
  }
  return resolved;
}

function serveStatic(req, res, pathname) {
  const filePath = safeJoin(PUBLIC_DIR, pathname);
  if (!filePath) {
    sendText(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      if (pathname !== "/" && pathname !== "/index.html") {
        sendText(res, 404, "Not Found");
        return;
      }
      fs.readFile(path.join(PUBLIC_DIR, "index.html"), (fallbackError, fallbackData) => {
        if (fallbackError) {
          sendText(res, 500, "Unable to load page");
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(fallbackData);
      });
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = requestUrl.pathname;

  if (pathname.startsWith("/api/")) {
    const handled = handleApi(req, res, pathname, requestUrl.searchParams);
    if (!handled) {
      sendJson(res, 404, { error: "接口不存在" });
    }
    return;
  }

  serveStatic(req, res, pathname);
});

ensureDatabase();

server.listen(PORT, HOST, () => {
  console.log(`Headhunter system is running at http://${HOST}:${PORT}`);
});
