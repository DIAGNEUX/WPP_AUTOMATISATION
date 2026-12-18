import { spawn } from "node:child_process";
import { resolve } from "node:path";

const children = [];

function run(label, command, args) {
  const child = spawn(command, args, {
    stdio: "inherit",
    shell: false,
    env: process.env,
  });

  child.on("exit", (code) => {
    if (code && code !== 0) {
      process.exitCode = code;
    }
  });

  children.push(child);
  return child;
}

const server = run("server", process.execPath, ["server/agents-server.mjs"]);
const vite = run("vite", process.execPath, [resolve("node_modules", "vite", "bin", "vite.js")]);

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on("SIGINT", () => {
  shutdown("SIGINT");
  process.exit(0);
});

process.on("SIGTERM", () => {
  shutdown("SIGTERM");
  process.exit(0);
});

server.on("exit", () => {
  if (!vite.killed) {
    vite.kill("SIGTERM");
  }
});

vite.on("exit", () => {
  if (!server.killed) {
    server.kill("SIGTERM");
  }
});
