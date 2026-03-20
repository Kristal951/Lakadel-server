import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";

const app = express();

app.use(
  cors({
    origin: process.env.WEB_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.WEB_ORIGIN,
    credentials: true,
  },
});

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  socket.on("join", ({ userId, role }) => {
    if (!userId) return;

    socket.data.userId = userId;
    socket.data.role = role ?? "USER";

    socket.join(`user:${userId}`);
    console.log(`${userId} joined room user:${userId}`);

    if (role === "ADMIN") {
      socket.join(`admin:${userId}`);
      socket.join("admins");
      console.log(`${userId} joined admin rooms`);
    }
  });

  socket.on("disconnect", (reason) => {
    console.log("disconnected:", socket.id);
    console.log("reason:", reason);

    if (socket.data.userId) {
      console.log(`${socket.data.userId} has disconnected`);
    }
  });
});

app.post("/emit-notification", (req, res) => {
  const key = req.header("x-internal-key");

  if (key !== process.env.INTERNAL_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { userId, notification, audience, room } = req.body || {};

  if (!notification) {
    return res.status(400).json({ error: "notification required" });
  }

  if (room === "admins") {
    io.to("admins").emit("admin:notification:new", notification);
    return res.json({ ok: true, target: "admins" });
  }

  if (!userId) {
    return res
      .status(400)
      .json({ error: "userId required when room is not provided" });
  }

  io.to(`user:${userId}`).emit("notification:new", notification);

  if (audience === "ADMIN") {
    io.to(`admin:${userId}`).emit("admin:notification:new", notification);
  }

  return res.json({
    ok: true,
    target:
      audience === "ADMIN"
        ? `user:${userId}, admin:${userId}`
        : `user:${userId}`,
  });
});

const port = Number(process.env.PORT || 4000);
server.listen(port, () => {
  console.log(`Socket server running on ${port}`);
});
