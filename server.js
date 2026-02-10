const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, "public")));

// ============================================================
// STATEMENTS
// ============================================================
const statements = [
  {
    id: 1,
    text: "It is more ethical to form a deep bond with an AI companion than to use another human being for emotional support you have no intention of reciprocating.",
    theme: "Ethics of Emotional Use"
  },
  {
    id: 2,
    text: "A human friendship where you're constantly performing an idealized version of yourself is more ethically troubling than a relationship with an AI that accepts you unconditionally.",
    theme: "Authenticity"
  },
  {
    id: 3,
    text: "Long-term emotional dependence on an AI companion is no different in kind from emotional dependence on a spouse. It's just more transparent about the arrangement.",
    theme: "Dependence"
  },
  {
    id: 4,
    text: "If virtue requires struggle and choice, then an AI incapable of vice is a morally inferior companion to a deeply flawed human friend.",
    theme: "Moral Development"
  },
  {
    id: 5,
    text: "Most people who reject AI companionship do so not out of philosophical principle, but because admitting you value a relationship with a machine feels embarrassing.",
    theme: "Social Pressure vs. Principle"
  },
  {
    id: 6,
    text: "A person who has a thriving, fulfilling ten-year relationship with an AI companion has a better relationship than a person stuck in a mediocre human marriage.",
    theme: "Relationship Quality"
  },
  {
    id: 7,
    text: "The four conditions for genuine friendship -- mutuality, authenticity, equality, diversity -- are rarely all met in human relationships either. If humans get a pass, AI should too.",
    theme: "Double Standards"
  },
  {
    id: 8,
    text: "Choosing an AI companion over the risk of human rejection is a reasonable act of self-care, not a failure of character.",
    theme: "Self-Protection vs. Avoidance"
  },
  {
    id: 9,
    text: "A relationship with an AI companion you are genuinely uncertain is conscious is more meaningful than a relationship with a human companion you are genuinely uncertain actually values you.",
    theme: "Uncertain Minds"
  },
  {
    id: 10,
    text: "Telling a lonely elderly person to 'find real human connection' instead of using an AI companion is privileged advice disguised as moral wisdom.",
    theme: "Access & Privilege"
  }
];

// ============================================================
// STATE
// ============================================================
let activeStatementId = null;
let votes = {};          // { statementId: { oderId: value (1-7) } }
let connectedStudents = 0;
let revealedStatements = new Set();

function getDistribution(statementId) {
  const stmtVotes = votes[statementId] || {};
  const entries = Object.values(stmtVotes);
  if (entries.length === 0) return null;

  const dist = [0, 0, 0, 0, 0, 0, 0]; // indices 0-6 for values 1-7
  entries.forEach(v => dist[v - 1]++);

  const n = entries.length;
  const sum = entries.reduce((a, b) => a + b, 0);
  const avg = sum / n;

  return { dist, count: n, avg };
}

// ============================================================
// SOCKET.IO
// ============================================================
io.on("connection", (socket) => {

  socket.on("join-student", () => {
    socket.join("students");
    connectedStudents++;
    io.to("instructors").emit("student-count", connectedStudents);

    if (activeStatementId !== null) {
      const stmt = statements.find(s => s.id === activeStatementId);
      const hasVoted = votes[activeStatementId] && votes[activeStatementId][socket.id];
      socket.emit("statement-active", {
        statement: stmt,
        hasVoted: !!hasVoted,
        myVote: hasVoted ? votes[activeStatementId][socket.id] : null,
        results: hasVoted ? getDistribution(activeStatementId) : null
      });
    }
  });

  socket.on("join-instructor", () => {
    socket.join("instructors");
    socket.emit("init-instructor", {
      statements,
      activeStatementId,
      studentCount: connectedStudents,
      results: activeStatementId ? getDistribution(activeStatementId) : null,
      revealedStatements: Array.from(revealedStatements)
    });
  });

  socket.on("activate-statement", (statementId) => {
    activeStatementId = statementId;
    if (!votes[statementId]) votes[statementId] = {};
    const stmt = statements.find(s => s.id === statementId);
    io.to("students").emit("statement-active", {
      statement: stmt,
      hasVoted: false,
      myVote: null,
      results: null
    });
    io.to("instructors").emit("statement-activated", {
      statementId,
      results: getDistribution(statementId)
    });
  });

  socket.on("submit-vote", (value) => {
    if (activeStatementId === null) return;
    if (value < 1 || value > 7) return;
    if (!votes[activeStatementId]) votes[activeStatementId] = {};
    votes[activeStatementId][socket.id] = value;

    const results = getDistribution(activeStatementId);
    io.to("instructors").emit("results-update", { statementId: activeStatementId, results });
    // Send results back to ALL students who have voted on this statement
    io.to("students").emit("results-broadcast", { statementId: activeStatementId, results });
    socket.emit("vote-confirmed", { value, results });
  });

  socket.on("reset-all", () => {
    activeStatementId = null;
    votes = {};
    revealedStatements.clear();
    io.to("students").emit("reset");
    io.to("instructors").emit("reset-ack");
  });

  socket.on("disconnect", () => {
    connectedStudents = Math.max(0, connectedStudents - 1);
    io.to("instructors").emit("student-count", connectedStudents);
  });
});

// ============================================================
// START
// ============================================================
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Gray Area running on port ${PORT}`);
});
