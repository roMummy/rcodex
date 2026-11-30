import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Desktop R2 脚本先发布产物和稳定入口，最后发布更新 Feed", async () => {
  const source = await readFile(
    new URL("../../../scripts/publish_desktop_r2.sh", import.meta.url),
    "utf8",
  );

  for (const value of [
    "rCodex-${version}-windows-x64-setup.exe",
    "rCodex-${version}-windows-x64-setup.exe.blockmap",
    "rCodex-windows-x64-setup.exe",
    "rCodex-${version}-macos-arm64.dmg",
    "rCodex-${version}-macos-arm64.zip",
    "rCodex-${version}-macos-arm64.zip.blockmap",
    "rCodex-macos-arm64.dmg",
    "latest.yml",
    "latest-mac.yml",
  ]) {
    assert.equal(source.includes(value), true);
  }
  assert.match(source, /rcodex\/desktop\//);
  assert.match(source, /createReadStream/);
  assert.match(source, /R2_ENV_FILE/);
  assert.match(source, /R2_PUBLIC_BASE_URL/);
  assert.match(source, /versionedItems[\s\S]*stableItems[\s\S]*feedItems/);
  assert.match(source, /publishGroup\(versionedItems\)[\s\S]*publishGroup\(stableItems\)[\s\S]*publishGroup\(feedItems\)/);
  assert.match(source, /feedItems[\s\S]*max-age=0, must-revalidate/);
  assert.match(source, /versionedItems[\s\S]*max-age=31536000, immutable/);
  assert.match(source, /verifyPublicObject/);
  assert.doesNotMatch(source, /apps\/website|deploy\/version\/version\.json/);
});
