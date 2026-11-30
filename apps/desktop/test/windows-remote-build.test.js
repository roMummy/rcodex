import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const orchestratorUrl = new URL(
  "../../../scripts/build_desktop_windows_remote.sh",
  import.meta.url,
);
const runnerUrl = new URL(
  "../../../scripts/lib/desktop_windows_remote_runner.sh",
  import.meta.url,
);

test("Windows 远程调度器隐藏凭据并校验回传产物", async () => {
  const source = await readFile(orchestratorUrl, "utf8");

  assert.match(source, /\.local\/desktop-build\.env/);
  assert.match(source, /RCODEX_DESKTOP_WINDOWS_HOST/);
  assert.match(source, /RCODEX_DESKTOP_WINDOWS_USER/);
  assert.match(source, /RCODEX_DESKTOP_WINDOWS_SSH_PASSWORD/);
  assert.match(source, /RCODEX_DESKTOP_WINDOWS_GIT_URL/);
  assert.match(source, /desktop_windows_remote_runner\.sh/);
  assert.match(source, /pexpect\.spawn/);
  assert.match(source, /echo=False/);
  assert.match(source, /logfile_read = sys\.stdout/);
  assert.match(source, /__RCODEX_DESKTOP_WINDOWS_READY__/);
  assert.equal((source.match(/password_prompts > 2/g) || []).length, 2);
  assert.match(source, /scp/);
  assert.match(source, /verify_transferred_artifact/);
  assert.match(source, /--artifact-path/);
  assert.match(source, /--metadata-path/);
  assert.match(source, /sha256sum/);
  assert.match(source, /git rev-parse HEAD/);
  assert.equal(
    source.indexOf("--metadata-path") < source.indexOf('mv "$stage_installer"'),
    true,
  );
  assert.doesNotMatch(
    source,
    /RCODEX_DESKTOP_WINDOWS_SSH_PASSWORD=["'][^$]/,
  );
  assert.doesNotMatch(source, /https?:\/\/[^\s]+:[^\s]+@/);
});

test("Windows 远端 Runner 固定环境、容量边界和构建锁", async () => {
  const source = await readFile(runnerUrl, "utf8");

  assert.match(source, /node_version="v22\.22\.2"/);
  assert.match(source, /node_archive="node-\$\{node_version\}-linux-x64\.tar\.xz"/);
  assert.match(source, /SHASUMS256\.txt/);
  assert.match(source, /sha256sum --check/);
  assert.match(source, /windows-build\.lock/);
  assert.match(source, /20971520/);
  assert.match(source, /uname -m/);
  assert.match(source, /docker info/);
  assert.match(source, /fetch --prune rcodex-build main/);
  assert.match(source, /git checkout --detach/);
  assert.match(source, /git rev-parse HEAD/);
  assert.match(source, /build_desktop_windows\.sh/);
  assert.match(source, /RCODEX_DESKTOP_BUILDER_CACHE/);
  assert.match(source, /installerSha256/);
  assert.match(source, /updateMetadataSha256/);
  assert.doesNotMatch(source, /docker (system|builder|image) prune/);
  assert.doesNotMatch(source, /https?:\/\/[^\s]+:[^\s]+@/);
});
