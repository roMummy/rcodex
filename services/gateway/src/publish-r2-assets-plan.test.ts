import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);
const plannerUrl = pathToFileURL(
  path.join(repositoryRoot, "scripts", "publish_r2_assets_plan.mjs"),
).href;

interface PublishItem {
  source: string;
  key: string;
  cacheControl?: string;
}

interface PublishPlan {
  appVersion: string;
  gatewayVersion: string;
  items: PublishItem[];
}

interface PlannerModule {
  buildR2PublishPlan(options: {
    root: string;
    appVersionOverride?: string;
    metadataOnly?: boolean;
  }): PublishPlan;
}

async function writeFixture(root: string): Promise<void> {
  const releaseDir = path.join(root, "apps", "mobile", "build", "app", "outputs", "apk", "prod", "release");
  const versionDir = path.join(root, "deploy", "version");
  const releasesDir = path.join(versionDir, "releases");
  const scriptsDir = path.join(root, "scripts");

  await mkdir(releaseDir, { recursive: true });
  await mkdir(releasesDir, { recursive: true });
  await mkdir(scriptsDir, { recursive: true });
  await writeFile(
    path.join(versionDir, "version.json"),
    JSON.stringify({
      gateway: { latestVersion: "1.5.4" },
      app: { latestVersion: "1.5.3" },
    }),
  );
  await writeFile(path.join(releasesDir, "1.5.3.md"), "app release");
  await writeFile(path.join(releasesDir, "1.5.4.md"), "gateway release");
  await writeFile(path.join(versionDir, "gateway-upgrade.md"), "gateway upgrade");
  await writeFile(path.join(scriptsDir, "install_gateway.sh"), "#!/bin/sh\n");
  await writeFile(path.join(releaseDir, "rCodex-1.5.3.apk"), "versioned apk");
  await writeFile(path.join(releaseDir, "rCodex-latest.apk"), "latest apk");
  await writeFile(path.join(releaseDir, "rCodex-1.5.3.ipa"), "versioned ipa");
  await writeFile(path.join(releaseDir, "rCodex-latest.ipa"), "latest ipa");
  await writeFile(path.join(releaseDir, "ignore.txt"), "ignored");
}

test("R2 发布对象规划区分 Gateway 元数据模式与完整 App 模式", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "rcodex-r2-plan-"));

  try {
    await writeFixture(tempRoot);
    const { buildR2PublishPlan } = (await import(plannerUrl)) as PlannerModule;

    const metadataPlan = buildR2PublishPlan({ root: tempRoot, metadataOnly: true });
    assert.equal(metadataPlan.gatewayVersion, "1.5.4");
    assert.equal(metadataPlan.appVersion, "1.5.3");
    assert.deepEqual(
      metadataPlan.items.map((item) => item.key),
      [
        "rcodex/version.json",
        "rcodex/releases/1.5.4.html",
        "rcodex/deploy.html",
        "rcodex/install.sh",
      ],
    );
    assert.equal(
      metadataPlan.items.some((item) => /latest\.html|\.(?:apk|ipa)$/.test(item.key)),
      false,
    );

    const fullPlan = buildR2PublishPlan({ root: tempRoot });
    assert.equal(fullPlan.gatewayVersion, "1.5.4");
    assert.equal(fullPlan.appVersion, "1.5.3");
    assert.deepEqual(
      new Set(fullPlan.items.map((item) => item.key)),
      new Set([
        "rcodex/version.json",
        "rcodex/releases/1.5.3.html",
        "rcodex/releases/latest.html",
        "rcodex/deploy.html",
        "rcodex/install.sh",
        "rcodex/rCodex-1.5.3.apk",
        "rcodex/rCodex-latest.apk",
        "rcodex/rCodex-1.5.3.ipa",
        "rcodex/rCodex-latest.ipa",
      ]),
    );
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test("R2 发布脚本接入仅元数据模式和独立对象规划器", async () => {
  const source = await readFile(
    path.join(repositoryRoot, "scripts", "publish_r2_assets.sh"),
    "utf8",
  );

  assert.match(source, /--metadata-only/);
  assert.match(source, /METADATA_ONLY/);
  assert.match(source, /publish_r2_assets_plan\.mjs/);
  assert.match(source, /buildR2PublishPlan/);
});

test("R2 固定入口禁止缓存，版本化安装包保留既有策略", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rcodex-r2-cache-"));
  try {
    await writeFixture(root);
    const { buildR2PublishPlan } = (await import(plannerUrl)) as PlannerModule;
    for (const metadataOnly of [false, true]) {
      const plan = buildR2PublishPlan({ root, metadataOnly });
      for (const item of plan.items) {
        if (/rcodex\/(?:version\.json|deploy\.html|install\.sh|releases\/latest\.html|rCodex-latest\.(?:apk|ipa))$/.test(item.key)) {
          assert.equal(item.cacheControl, "no-store, max-age=0", item.key);
        } else {
          assert.equal(item.cacheControl, undefined, item.key);
        }
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("R2 发布上传实际携带并签名 Cache-Control，不改变固定与版本化 APK 的文件内容", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rcodex-r2-upload-"));
  try {
    await writeFixture(root);
    for (const name of ["publish_r2_assets.sh", "publish_r2_assets_plan.mjs"]) {
      await writeFile(path.join(root, "scripts", name), await readFile(path.join(repositoryRoot, "scripts", name)));
    }
    const output = path.join(root, "requests.json");
    const preload = path.join(root, "capture.cjs");
    // 子进程仅捕获上传请求，所有网络访问均被替换，不使用真实云端凭据。
    await writeFile(preload, `
const fs = require('node:fs');
const requests = [];
global.fetch = async (url, options) => {
  if (options.method !== 'PUT') throw new Error('unexpected network request');
  requests.push({path: url.pathname, headers: options.headers, body: options.body.toString()});
  return {ok: true};
};
process.on('exit', () => fs.writeFileSync(process.env.CAPTURE_FILE, JSON.stringify(requests)));
`);
    await promisify(execFile)("bash", [path.join(root, "scripts", "publish_r2_assets.sh"), "--skip-public-check"], {
      timeout: 10000,
      env: {
        ...process.env,
        NODE_OPTIONS: `--require=${preload}`,
        CAPTURE_FILE: output,
        R2_ENV_FILE: path.join(root, "no-credentials.env"),
        R2_ACCOUNT_ID: "test-account",
        R2_ACCESS_KEY_ID: "test-access",
        R2_SECRET_ACCESS_KEY: "test-secret",
        R2_BUCKET: "test-bucket",
        R2_ENDPOINT: "https://test-account.invalid",
        R2_PUBLIC_BASE_URL: "https://downloads.invalid",
      },
    });
    const requests = JSON.parse(await readFile(output, "utf8")) as Array<{
      path: string; headers: Record<string, string>; body: string;
    }>;
    assert.equal(requests.length, 9);
    const latest = requests.find((item) => item.path.endsWith("/rCodex-latest.apk"))!;
    const versioned = requests.find((item) => item.path.endsWith("/rCodex-1.5.3.apk"))!;
    assert.equal(latest.headers["cache-control"], "no-store, max-age=0");
    assert.match(latest.headers.authorization, /SignedHeaders=[^,]*cache-control/);
    assert.equal(latest.body, "latest apk");
    assert.equal(versioned.body, "versioned apk");
    assert.equal(versioned.headers["cache-control"], undefined);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
