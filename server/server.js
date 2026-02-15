const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const axios = require("axios");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const JUDGE0_HOST = "judge0-ce.p.rapidapi.com";
const JUDGE0_URL = `https://${JUDGE0_HOST}`;
const JUDGE0_API_KEY = process.env.JUDGE0_API_KEY;
const JUDGE0_POLL_INTERVAL_MS = 1200;
const JUDGE0_MAX_POLLS = 25;

const app = express();
app.use(cors());
app.use(express.json());

function getLanguageId(language) {
  switch (language) {
    case "javascript":
      return 63;
    case "python":
      return 71;
    case "java":
      return 62;
    case "c_cpp":
      return 54;
    case "typescript":
      return 74;
    case "golang":
      return 60;
    case "html":
      return 76;
    default:
      return 63;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createJudgeHeaders() {
  return {
    "content-type": "application/json",
    "X-RapidAPI-Host": JUDGE0_HOST,
    "X-RapidAPI-Key": JUDGE0_API_KEY,
  };
}

async function executeCode(language, code) {
  const createResponse = await axios.request({
    method: "POST",
    url: `${JUDGE0_URL}/submissions`,
    params: { base64_encoded: "true", fields: "*" },
    headers: createJudgeHeaders(),
    timeout: 15000,
    data: {
      language_id: getLanguageId(language),
      source_code: Buffer.from(code).toString("base64"),
    },
  });

  const token = createResponse.data.token;
  for (let i = 0; i < JUDGE0_MAX_POLLS; i += 1) {
    await wait(JUDGE0_POLL_INTERVAL_MS);
    const resultResponse = await axios.get(
      `${JUDGE0_URL}/submissions/${token}?base64_encoded=true`,
      {
        headers: createJudgeHeaders(),
        timeout: 15000,
      }
    );
    if (resultResponse.data?.status?.id > 2) {
      return resultResponse.data;
    }
  }

  const timeoutError = new Error("Execution polling timed out");
  timeoutError.statusCode = 504;
  throw timeoutError;
}

async function executeHandler(req, res) {
  const { language, code } = req.body || {};

  if (!JUDGE0_API_KEY) {
    return res.status(500).json({ error: "Missing JUDGE0_API_KEY on server." });
  }
  if (typeof code !== "string" || code.length === 0) {
    return res.status(400).json({ error: "Code is required." });
  }

  try {
    const result = await executeCode(language, code);
    return res.json(result);
  } catch (error) {
    const status = error.statusCode || 500;
    const payload = error.response?.data;
    console.error("Execution error:", payload || error.message);
    return res.status(status).json({
      error: status === 504 ? "Execution timed out." : "Failed to execute code.",
    });
  }
}

app.post("/execute", executeHandler);
app.post("/api/execute", executeHandler);

app.get("/", (req, res) => {
  res.send("Hello from the server!");
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const socketUsers = new Map();
const roomState = new Map();

async function getUsersInRoom(roomId) {
  const socketIds = await io.in(roomId).allSockets();
  const users = [];
  socketIds.forEach((socketId) => {
    const user = socketUsers.get(socketId);
    if (user?.username) {
      users.push(user.username);
    }
  });
  return users;
}

async function broadcastUsers(roomId) {
  const userslist = await getUsersInRoom(roomId);
  io.to(roomId).emit("updating client list", { userslist });
  if (userslist.length === 0) {
    roomState.delete(roomId);
  }
}

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "realtime-server",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    connectedSockets: io.engine.clientsCount,
    activeRooms: roomState.size,
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "realtime-server",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    connectedSockets: io.engine.clientsCount,
    activeRooms: roomState.size,
  });
});

async function leaveRoom(socket, roomId) {
  const user = socketUsers.get(socket.id);
  if (!user || user.roomId !== roomId) {
    return;
  }
  socket.to(roomId).emit("member left", { username: user.username });
  socketUsers.delete(socket.id);
  socket.leave(roomId);
  await broadcastUsers(roomId);
}

io.on("connection", (socket) => {
  console.log("A user connected", socket.id);

  socket.on("when a user joins", async ({ roomId, username }) => {
    if (!roomId || !username) {
      return;
    }

    const existing = socketUsers.get(socket.id);
    if (existing && existing.roomId !== roomId) {
      await leaveRoom(socket, existing.roomId);
    }

    socket.join(roomId);
    socketUsers.set(socket.id, { roomId, username });

    if (!roomState.has(roomId)) {
      roomState.set(roomId, { code: "", languageUsed: "javascript" });
    }

    const state = roomState.get(roomId);
    await broadcastUsers(roomId);

    socket.emit("on language change", { languageUsed: state.languageUsed });
    socket.emit("on code change", { code: state.code });
    socket.to(roomId).emit("new member joined", { username });
  });

  socket.on("update language", ({ roomId, languageUsed }) => {
    const user = socketUsers.get(socket.id);
    if (!user || user.roomId !== roomId) {
      return;
    }
    const current = roomState.get(roomId) || { code: "", languageUsed: "javascript" };
    current.languageUsed = languageUsed;
    roomState.set(roomId, current);
    socket.to(roomId).emit("on language change", { languageUsed });
  });

  socket.on("update code", ({ roomId, code }) => {
    const user = socketUsers.get(socket.id);
    if (!user || user.roomId !== roomId) {
      return;
    }
    const current = roomState.get(roomId) || { code: "", languageUsed: "javascript" };
    current.code = code;
    roomState.set(roomId, current);
    socket.to(roomId).emit("on code change", { code });
  });

  socket.on("send message", ({ roomId, message, username }) => {
    const user = socketUsers.get(socket.id);
    if (!user || user.roomId !== roomId) {
      return;
    }
    socket.to(roomId).emit("receive message", { message, username });
  });

  socket.on("typing", ({ roomId, username }) => {
    const user = socketUsers.get(socket.id);
    if (!user || user.roomId !== roomId) {
      return;
    }
    socket.to(roomId).emit("user typing", { username });
  });

  socket.on("leave room", async ({ roomId }) => {
    await leaveRoom(socket, roomId);
  });

  socket.on("disconnecting", async () => {
    const user = socketUsers.get(socket.id);
    if (user) {
      await leaveRoom(socket, user.roomId);
    }
  });

  socket.on("disconnect", () => {
    console.log("A user disconnected", socket.id);
  });
});

const PORT = process.env.PORT || 5001;
server.listen(PORT, () => {
  console.log(`listening on port: ${PORT}`);
});
