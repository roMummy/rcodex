import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const macBuildUrl = new URL(
  "../../../scripts/build_desktop_macos_remote.sh",
  import.meta.url,
);
const macRunnerUrl = new URL(
  "../../../scripts/lib/desktop_macos_remote_runner.sh",
  import.meta.url,
);
const releaseBuildUrl = new URL(
  "../../../scripts/build_desktop_release.sh",
  import.meta.url,
);
const envTemplateUrl = new URL(
  "../../../config/desktop-build.env.example",
  import.meta.url,
);
const runbookUrl = new URL(
  "../../../docs/deploy/desktop-release-runbook.md",
  import.meta.url,
);
const packageUrl = new URL("../package.json", import.meta.url);

test("macOS 调度器从本地环境读取凭据并隐藏 SSH 输入", async () => {
  const source = await readFile(macBuildUrl, "utf8");

  assert.match(source, /\.local\/desktop-build\.env/);
  assert.match(source, /RCODEX_DESKTOP_MAC_HOST/);
  assert.match(source, /RCODEX_DESKTOP_MAC_USER/);
  assert.match(source, /RCODEX_DESKTOP_MAC_SSH_PASSWORD/);
  assert.match(source, /RCODEX_DESKTOP_MAC_KEYCHAIN_PASSWORD/);
  assert.match(source, /RCODEX_DESKTOP_MAC_GIT_URL/);
  assert.match(source, /pexpect\.spawn/);
  assert.match(source, /echo=False/);
  assert.match(source, /logfile_read = sys\.stdout/);
  assert.doesNotMatch(source, /RCODEX_DESKTOP_MAC_SSH_PASSWORD=["'][^$]/);
  assert.doesNotMatch(source, /RCODEX_DESKTOP_MAC_KEYCHAIN_PASSWORD=["'][^$]/);
});

test("macOS 固定远端目录、Node 版本、Git 提交和完整构建链", async () => {
  const [orchestrator, runner] = await Promise.all([
    readFile(macBuildUrl, "utf8"),
    readFile(macRunnerUrl, "utf8"),
  ]);

  assert.match(orchestrator, /RCODEX_DESKTOP_MAC_REMOTE_ROOT/);
  assert.match(orchestrator, /git rev-parse HEAD/);
  assert.match(orchestrator, /desktop_macos_remote_runner\.sh/);
  assert.match(orchestrator, /scp/);
  assert.match(orchestrator, /sha256sum/);
  assert.match(orchestrator, /verify_transferred_artifact "DMG"/);
  assert.match(orchestrator, /macos-arm64\.zip/);
  assert.match(orchestrator, /latest-mac\.yml/);
  assert.match(orchestrator, /verify_transferred_artifact "ZIP"/);
  assert.match(orchestrator, /远端与本机 \$label SHA256 不一致/);

  assert.match(runner, /v22\.22\.2/);
  assert.match(runner, /uname -m/);
  assert.match(runner, /git fetch/);
  assert.match(runner, /git merge --ff-only/);
  assert.match(runner, /git rev-parse HEAD/);
  assert.match(runner, /npm ci/);
  assert.match(runner, /npm run check/);
  assert.match(runner, /npm audit --audit-level=low/);
  assert.match(runner, /npm run smoke/);
  assert.match(runner, /npm run pack:macos/);
  assert.match(runner, /npm run verify:macos/);
  assert.match(runner, /verify-update-metadata\.js" --platform macos/);
  assert.match(runner, /latest-mac\.yml/);
  assert.match(runner, /security unlock-keychain/);
  assert.match(runner, /RCODEX_DESKTOP_MAC_GIT_URL_B64/);
  assert.doesNotMatch(runner, /https?:\/\/[^\s]+:[^\s]+@/);
});

test("统一入口默认串行双平台且只有显式参数才发布 R2", async () => {
  const source = await readFile(releaseBuildUrl, "utf8");

  const windowsIndex = source.indexOf("build_desktop_windows_remote.sh");
  const macosIndex = source.indexOf("build_desktop_macos_remote.sh");
  assert.equal(windowsIndex >= 0, true);
  assert.equal(macosIndex > windowsIndex, true);
  assert.match(source, /--windows-only/);
  assert.match(source, /--macos-only/);
  assert.match(source, /--publish-r2/);
  assert.match(source, /release:prepare/);
  assert.match(source, /publish_desktop_r2\.sh/);
  assert.match(source, /单平台构建不能发布 R2/);
});

test("package.json 暴露 Windows 远程、本地诊断和双平台构建入口", async () => {
  const pkg = JSON.parse(await readFile(packageUrl, "utf8"));

  assert.equal(
    pkg.scripts["build:windows:fixed"],
    "bash ../../scripts/build_desktop_windows_remote.sh",
  );
  assert.equal(
    pkg.scripts["build:windows:local"],
    "bash ../../scripts/build_desktop_windows.sh",
  );
  assert.equal(
    pkg.scripts["build:macos:remote"],
    "bash ../../scripts/build_desktop_macos_remote.sh",
  );
  assert.equal(
    pkg.scripts["build:release"],
    "bash ../../scripts/build_desktop_release.sh",
  );
});

test("发布手册覆盖首次配置、一键发布、单平台构建和失败恢复", async () => {
  const [template, runbook] = await Promise.all([
    readFile(envTemplateUrl, "utf8"),
    readFile(runbookUrl, "utf8"),
  ]);

  assert.match(template, /^RCODEX_DESKTOP_WINDOWS_HOST=192\.168\.1\.20$/m);
  assert.match(template, /^RCODEX_DESKTOP_WINDOWS_USER=your-user$/m);

  for (const name of [
    "RCODEX_DESKTOP_WINDOWS_SSH_PASSWORD",
    "RCODEX_DESKTOP_WINDOWS_GIT_URL",
    "RCODEX_DESKTOP_MAC_HOST",
    "RCODEX_DESKTOP_MAC_USER",
    "RCODEX_DESKTOP_MAC_SSH_PASSWORD",
    "RCODEX_DESKTOP_MAC_GIT_URL",
    "RCODEX_DESKTOP_MAC_KEYCHAIN_PASSWORD",
    "RCODEX_DESKTOP_MAC_CSC_NAME",
  ]) {
    assert.match(template, new RegExp(`^${name}=$`, "m"));
  }
  assert.doesNotMatch(template, /https?:\/\/[^\s]+:[^\s]+@/);

  assert.match(runbook, /\.local\/desktop-build\.env/);
  assert.match(runbook, /RCODEX_DESKTOP_WINDOWS_HOST/);
  assert.match(runbook, /20 GiB/);
  assert.match(runbook, /不自动.*Docker.*prune/);
  assert.match(runbook, /build_desktop_release\.sh --publish-r2/);
  assert.match(runbook, /--windows-only/);
  assert.match(runbook, /--macos-only/);
  assert.match(runbook, /publish_desktop_r2\.sh/);
  assert.match(runbook, /公网完整文件/);
  assert.match(runbook, /失败恢复/);
  assert.match(runbook, /Windows 10\/11 真机/);
  assert.match(runbook, /已签名、未公证/);
});
