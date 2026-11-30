import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const pages = ["index.html", "product.html", "deploy/index.html", "deploy/windows.html", "deploy/macos.html", "deploy/linux.html"];
const errors = [];
const contents = new Map(pages.map((page) => [page, readFileSync(join(root, page), "utf8")]));
const ids = new Map([...contents].map(([page, html]) => [page, [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])]));
const cssFiles = ["styles/base.css", "styles/components.css", "styles/home.css", "styles/marketing.css", "styles/docs.css"];
const script = readFileSync(join(root, "app.js"), "utf8");
const css = cssFiles.map((file) => readFileSync(join(root, file), "utf8")).join("\n");
const home = contents.get("index.html");

for (const [page, html] of contents) {
  for (const [pattern, message] of [
    [/<html\s+lang="zh-CN"/i, "缺少中文语言声明"],
    [/<meta\s+name="viewport"/i, "缺少 viewport"],
    [/<meta\s+name="description"/i, "缺少页面描述"],
    [/<main\b/i, "缺少主要内容语义"],
    [/<title>.+?<\/title>/i, "缺少页面标题"],
  ]) if (!pattern.test(html)) errors.push(`${page}: ${message}`);
  if ((html.match(/<h1\b/gi) ?? []).length !== 1) errors.push(`${page}: 必须有且只有一个 h1`);
  if (new Set(ids.get(page)).size !== ids.get(page).length) errors.push(`${page}: 存在重复 id`);
  if (/\sstyle="/i.test(html)) errors.push(`${page}: 不得使用内联样式`);
  if (/<(?:script|link)\b[^>]*(?:src|href)="https?:/i.test(html)) errors.push(`${page}: 不得加载外部脚本或样式`);

  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/gi)) checkReference(page, match[1]);
  for (const match of html.matchAll(/\bsrcset="([^"]+)"/gi)) {
    for (const entry of match[1].split(",")) checkReference(page, entry.trim().split(/\s+/)[0]);
  }
  for (const match of html.matchAll(/\baria-(?:controls|labelledby)="([^"]+)"/gi)) {
    for (const id of match[1].split(/\s+/)) if (!ids.get(page).includes(id)) errors.push(`${page}: ARIA 目标不存在 ${id}`);
  }
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt="[^"]*"/i.test(match[0])) errors.push(`${page}: 图片缺少 alt`);
    if (!/\bwidth="\d+"/i.test(match[0]) || !/\bheight="\d+"/i.test(match[0])) errors.push(`${page}: 图片缺少预留尺寸`);
  }
  requireText(page, html, ["data-contact-menu", "wecom-contact.webp", "加入交流群"]);
}

requireText("index.html", home, ["离开电脑，", "AI 开发继续", 'id="download"', 'id="cross-device"', "landing-faq", "npm install -g @rcodex-lab/gateway", "rcodex-gateway setup", "rcodex-gateway start", "不能直接扫码安装", "电脑休眠或关机", "qr-android-latest.svg", "qr-ios-latest.svg"]);
for (const path of ["rCodex-latest.apk", "rCodex-latest.ipa", "releases/latest.html", "deploy.html"]) {
  requireText("index.html", home, [`https://dl.rcodex.org/rcodex/${path}`]);
}
requireText("product.html", contents.get("product.html"), ["自有服务器", "私有部署", "Gateway Console", "定时任务"]);
for (const page of pages.filter((page) => page.startsWith("deploy/"))) {
  const html = contents.get(page);
  const install = /\/(?:macos|linux)\.html$/.test(page)
    ? "https://dl.rcodex.org/rcodex/install.sh"
    : "npm install -g @rcodex-lab/gateway";
  requireText(page, html, [install, "rcodex-gateway service"]);
  if (/docker/i.test(html)) errors.push(`${page}: 不得展示已下线的 Docker 部署入口`);
}

const allHtml = [...contents.values()].join("\n");
for (const [pattern, message] of [
  [/fonts\.googleapis\.com|@import\s/i, "不得依赖外部字体或远程样式"],
  [/gsap|ScrollTrigger|requestAnimationFrame|setInterval/i, "不得恢复重型动画依赖或常驻循环"],
  [/desktop-console-hero|mobile-session-current|app-conversation-detail\.jpg|app-home-dashboard\.jpg/i, "不得引用历史产品截图"],
  [/https?:\/\/(?:192\.168\.|10\.\d+\.|172\.(?:1[6-9]|2\d|3[01])\.)/i, "不得包含内网地址"],
  [/https?:\/\/(?!dl\.rcodex\.org)[^\s"<>]+\.(?:apk|ipa)/i, "安装包必须使用 dl.rcodex.org 下载域名"],
  [/rCodex-\d[^\s"<>]*\.(?:apk|ipa)/i, "官网必须使用无版本安装包入口"],
]) if (pattern.test(allHtml + "\n" + script)) errors.push(message);
if (/fonts\.googleapis\.com|@import\s/i.test(css)) errors.push("样式不得依赖外部字体或远程样式");

for (const file of cssFiles) {
  for (const match of readFileSync(join(root, file), "utf8").matchAll(/url\(["']?([^)'"\s]+)["']?\)/g)) checkReference(file, match[1]);
}
for (const [file, budget] of [
  ["assets/console-product-demo.webp", 150 * 1024],
  ["assets/console-product-demo-small.webp", 80 * 1024],
  ["assets/mobile-product-demo.webp", 100 * 1024],
  ["assets/mobile-product-demo-small.webp", 60 * 1024],
]) checkBudget(file, statSync(join(root, file)).size, budget);

// 将 picture 的所有候选都计入上限，保证切换断点后也不会突破资源预算。
const eager = new Set(["index.html", "app.js", "styles/base.css", "styles/components.css", "styles/home.css"]);
const initial = new Set(eager);
for (const match of home.matchAll(/<(?:img|source)\b[^>]*>/gi)) {
  for (const attr of match[0].matchAll(/\b(?:src|srcset)="([^"]+)"/gi)) {
    const path = attr[1].split(/\s+/)[0].replace(/^\.\//, "");
    initial.add(path);
    if (!/loading="lazy"/.test(match[0])) eager.add(path);
  }
}
const bytes = (files) => [...files].reduce((sum, file) => sum + statSync(join(root, file)).size, 0);
checkBudget("首页关键资源（全部候选）", bytes(eager), 700 * 1024);
checkBudget("首页全部资源（含懒加载）", bytes(initial), 1200 * 1024);

if (errors.length) {
  console.error(`Website checks failed:\n${errors.map((error) => `- ${error}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`Website checks passed (${pages.length} pages).`);
  console.log(`首页资源上限：关键 ${(bytes(eager) / 1024).toFixed(1)} KiB，全部 ${(bytes(initial) / 1024).toFixed(1)} KiB。`);
}

function checkReference(page, value) {
  if (/^(?:https?:|mailto:|tel:|data:)/i.test(value)) return;
  const [path, hash] = value.split("#");
  const target = resolve(dirname(join(root, page)), path.split("?")[0] || page.split("/").at(-1));
  if (!existsSync(target)) { errors.push(`${page}: 本地目标不存在 ${value}`); return; }
  // SVG 片段由 SVG 自身定义；HTML 锚点必须能在对应文档找到。
  if (hash && target.endsWith(".html")) {
    const targetPage = pages.find((candidate) => join(root, candidate) === target);
    if (targetPage && !ids.get(targetPage).includes(decodeURIComponent(hash))) errors.push(`${page}: 锚点不存在 ${value}`);
  }
}
function requireText(page, html, values) {
  for (const value of values) if (!html.includes(value)) errors.push(`${page}: 缺少“${value}”`);
}
function checkBudget(file, actual, max) {
  if (actual > max) errors.push(`${file}: ${actual} 字节超过 ${max} 字节预算`);
}
