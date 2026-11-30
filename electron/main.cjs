const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const http = require("http");
const path = require("path");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function contentType(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

function createStaticServer(root) {
  const resolvedRoot = path.resolve(root);
  return http.createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) pathname += "index.html";
    const filePath = path.resolve(resolvedRoot, `.${pathname}`);
    if (filePath !== resolvedRoot && !filePath.startsWith(`${resolvedRoot}${path.sep}`)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }
    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
      response.writeHead(200, { "Content-Type": contentType(filePath) });
      response.end(data);
    });
  });
}

function listen(root) {
  return new Promise((resolve, reject) => {
    const server = createStaticServer(root);
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Could not bind the local table"));
        return;
      }
      resolve({ server, port: address.port });
    });
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

app.setName("Card City");

app.whenReady().then(async () => {
  const root = path.join(__dirname, "..", "dist");
  if (!fs.existsSync(path.join(root, "index.html"))) {
    const window = new BrowserWindow({ width: 640, height: 320, title: "Card City" });
    window.loadURL(`data:text/html,${encodeURIComponent("<h1>Build the web app first</h1><p>Run npm run build, then open Card City again.</p>")}`);
    return;
  }
  const { port } = await listen(root);
  const window = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 390,
    minHeight: 700,
    title: "Card City",
    backgroundColor: "#14081f",
    autoHideMenuBar: true,
  });
  await window.loadURL(`http://127.0.0.1:${port}/`);
});

app.on("window-all-closed", () => {
  app.quit();
});
