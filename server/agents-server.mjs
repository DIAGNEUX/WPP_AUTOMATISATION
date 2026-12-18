import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { ZipArchive } = require("archiver");

const PORT = Number(process.env.AGENTS_PORT || 8787);
const AGENTS_STORAGE_DIR = resolve(process.cwd(), ".data", "agents");
const AGENTS_INDEX_PATH = resolve(AGENTS_STORAGE_DIR, "index.json");
const AGENTS_DESCRIPTIONS_PATH = resolve(AGENTS_STORAGE_DIR, "descriptions.json");

mkdirSync(AGENTS_STORAGE_DIR, { recursive: true });

function safeFilename(input) {
  return basename(String(input || "file")).replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
}

function readRequestBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];

    request.on("data", (chunk) => {
      chunks.push(Buffer.from(chunk));
    });

    request.on("end", () => {
      resolveBody(Buffer.concat(chunks));
    });

    request.on("error", (error) => {
      rejectBody(error);
    });
  });
}

function loadAgentsIndex() {
  if (!existsSync(AGENTS_INDEX_PATH)) {
    return [];
  }

  try {
    const raw = readFileSync(AGENTS_INDEX_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAgentsIndex(entries) {
  writeFileSync(AGENTS_INDEX_PATH, JSON.stringify(entries, null, 2), "utf8");
}

function loadFolderDescriptions() {
  if (!existsSync(AGENTS_DESCRIPTIONS_PATH)) return {};
  try {
    const raw = readFileSync(AGENTS_DESCRIPTIONS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveFolderDescriptions(map) {
  writeFileSync(AGENTS_DESCRIPTIONS_PATH, JSON.stringify(map, null, 2), "utf8");
}

function serializeAgentEntries(entries) {
  return entries
    .map((entry) => {
      const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
      if (!existsSync(filepath)) return null;

      const stats = statSync(filepath);
      return {
        id: entry.id,
        name: entry.name,
        relativePath: entry.relativePath,
        mimeType: entry.mimeType,
        size: stats.size,
        createdAt: entry.createdAt,
      };
    })
    .filter(Boolean);
}

function parseJsonBody(buffer) {
  if (!buffer.length) return {};
  try {
    return JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new Error("Body JSON invalide.");
  }
}

function safeRelativePath(input, fallbackName) {
  const normalized = String(input || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized) return safeFilename(fallbackName);

  const parts = normalized
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part && part !== "." && part !== "..");

  if (!parts.length) return safeFilename(fallbackName);
  return parts.map((part) => safeFilename(part)).join("/");
}

function extractFolderKey(relativePath) {
  const normalized = String(relativePath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  const [first] = normalized.split("/").filter(Boolean);
  return first ? safeFilename(first) : "racine";
}

function listAgentFolders(entries) {
  const folderMap = new Map();
  const descriptions = loadFolderDescriptions();

  for (const entry of entries) {
    const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
    if (!existsSync(filepath)) continue;

    const folder = extractFolderKey(entry.relativePath);
    const stats = statSync(filepath);
    const current = folderMap.get(folder) || { folder, filesCount: 0, totalSize: 0, description: descriptions[folder] || "" };
    current.filesCount += 1;
    current.totalSize += stats.size;
    folderMap.set(folder, current);
  }

  return Array.from(folderMap.values()).sort((a, b) => a.folder.localeCompare(b.folder, "fr"));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, message) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(message);
}

const server = createServer(async (request, response) => {
  if (!request.url) {
    sendText(response, 400, "Bad request");
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (request.method === "GET" && url.pathname === "/api/agents") {
    const entries = loadAgentsIndex();
    sendJson(response, 200, { files: serializeAgentEntries(entries) });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/agents/folders") {
    const entries = loadAgentsIndex();
    sendJson(response, 200, { folders: listAgentFolders(entries) });
    return;
  }

  if (request.method === "PUT" && url.pathname === "/api/agents/folder-description") {
    try {
      const bodyBuffer = await readRequestBody(request);
      const payload = parseJsonBody(bodyBuffer);
      const folder = safeFilename(String(payload?.folder || "").trim());
      const description = String(payload?.description || "").slice(0, 300);
      if (!folder) {
        sendJson(response, 400, { message: "Dossier manquant." });
        return;
      }
      const descriptions = loadFolderDescriptions();
      descriptions[folder] = description;
      saveFolderDescriptions(descriptions);
      sendJson(response, 200, { ok: true });
      return;
    } catch (error) {
      sendJson(response, 400, { message: error instanceof Error ? error.message : "Erreur." });
      return;
    }
  }

  if (request.method === "GET" && url.pathname === "/api/agents/download-all.zip") {
    const entries = loadAgentsIndex();
    const validEntries = entries.filter((entry) => existsSync(resolve(AGENTS_STORAGE_DIR, entry.storedFilename)));

    if (!validEntries.length) {
      sendJson(response, 404, { message: "Aucun fichier à télécharger." });
      return;
    }

    response.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${encodeURIComponent("agents-files.zip")}"`,
      "Cache-Control": "no-store",
    });

    const archive = new ZipArchive({ zlib: { level: 9 } });
    archive.on("error", () => {
      if (!response.headersSent) {
        sendJson(response, 500, { message: "Erreur lors de la création de l'archive." });
      } else {
        response.end();
      }
    });

    archive.pipe(response);

    for (const entry of validEntries) {
      const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
      const archivePath = safeRelativePath(entry.relativePath, entry.name);
      archive.file(filepath, { name: archivePath });
    }

    void archive.finalize();
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/agents/download-folder.zip") {
    const requestedFolder = safeFilename(url.searchParams.get("folder") || "");
    if (!requestedFolder) {
      sendJson(response, 400, { message: "Dossier manquant." });
      return;
    }

    const entries = loadAgentsIndex();
    const validEntries = entries.filter((entry) => {
      const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
      if (!existsSync(filepath)) return false;
      return extractFolderKey(entry.relativePath) === requestedFolder;
    });

    if (!validEntries.length) {
      sendJson(response, 404, { message: "Aucun fichier trouvé pour ce dossier." });
      return;
    }

    response.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(`${requestedFolder}.zip`)}` + `"`,
      "Cache-Control": "no-store",
    });

    const archive = new ZipArchive({ zlib: { level: 9 } });
    archive.on("error", () => {
      if (!response.headersSent) {
        sendJson(response, 500, { message: "Erreur lors de la création de l'archive dossier." });
      } else {
        response.end();
      }
    });

    archive.pipe(response);

    for (const entry of validEntries) {
      const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
      const archivePath = safeRelativePath(entry.relativePath, entry.name);
      archive.file(filepath, { name: archivePath });
    }

    void archive.finalize();
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/agents/upload") {
    try {
      const bodyBuffer = await readRequestBody(request);
      const payload = parseJsonBody(bodyBuffer);
      const name = safeFilename(payload?.name || "agent-file");
      const relativePath = safeRelativePath(payload?.relativePath, name);
      const mimeType = String(payload?.mimeType || "application/octet-stream");
      const contentBase64 = String(payload?.contentBase64 || "");

      if (!contentBase64) {
        sendJson(response, 400, { message: "Fichier vide." });
        return;
      }

      const contentBuffer = Buffer.from(contentBase64, "base64");
      const id = randomUUID();
      const storedFilename = `${id}-${name}`;
      const storedPath = resolve(AGENTS_STORAGE_DIR, storedFilename);

      writeFileSync(storedPath, contentBuffer);

      const entries = loadAgentsIndex();
      entries.push({
        id,
        name,
        relativePath,
        mimeType,
        storedFilename,
        createdAt: new Date().toISOString(),
      });
      saveAgentsIndex(entries);

      sendJson(response, 201, { ok: true, id });
      return;
    } catch (error) {
      sendJson(response, 400, {
        message: error instanceof Error ? error.message : "Upload invalide.",
      });
      return;
    }
  }

  if (request.method === "GET" && url.pathname.startsWith("/api/agents/download/")) {
    const id = decodeURIComponent(url.pathname.replace("/api/agents/download/", ""));
    const entries = loadAgentsIndex();
    const fileEntry = entries.find((entry) => entry.id === id);

    if (!fileEntry) {
      sendJson(response, 404, { message: "Fichier introuvable." });
      return;
    }

    const filepath = resolve(AGENTS_STORAGE_DIR, fileEntry.storedFilename);
    if (!existsSync(filepath)) {
      sendJson(response, 404, { message: "Fichier absent du stockage." });
      return;
    }

    response.writeHead(200, {
      "Content-Type": fileEntry.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(fileEntry.name)}"`,
      "Cache-Control": "no-store",
    });

    const stream = createReadStream(filepath);
    stream.on("error", () => {
      if (!response.headersSent) {
        sendJson(response, 500, { message: "Erreur lecture fichier." });
      } else {
        response.end();
      }
    });
    stream.pipe(response);
    return;
  }

  if (request.method === "DELETE" && url.pathname === "/api/agents") {
    const entries = loadAgentsIndex();
    for (const entry of entries) {
      const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
      if (existsSync(filepath)) {
        rmSync(filepath, { force: true });
      }
    }
    saveAgentsIndex([]);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "DELETE" && url.pathname === "/api/agents/folder") {
    const targetFolder = safeFilename(url.searchParams.get("folder") || "");
    if (!targetFolder) {
      sendJson(response, 400, { message: "Dossier manquant." });
      return;
    }

    const entries = loadAgentsIndex();
    const remaining = [];

    for (const entry of entries) {
      if (extractFolderKey(entry.relativePath) === targetFolder) {
        const filepath = resolve(AGENTS_STORAGE_DIR, entry.storedFilename);
        if (existsSync(filepath)) {
          rmSync(filepath, { force: true });
        }
      } else {
        remaining.push(entry);
      }
    }

    saveAgentsIndex(remaining);
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { message: "Route introuvable." });
});

server.listen(PORT, () => {
  console.log(`[agents-server] listening on http://localhost:${PORT}`);
});
