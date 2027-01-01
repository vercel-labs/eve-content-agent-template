import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readdir, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import search from "../agent/subagents/researcher/tools/web_search.ts";

const run = promisify(execFile);
const root = resolve(import.meta.dirname, "..");
let copy;

before(async () => {
  copy = await mkdtemp(join(tmpdir(), "content-agent-"));
  await Promise.all(
    [
      "agent",
      "scripts",
      "shared-references",
      "package.json",
      "tsconfig.json",
    ].map((path) => cp(join(root, path), join(copy, path), { recursive: true }))
  );
  await symlink(join(root, "node_modules"), join(copy, "node_modules"), "dir");
});

after(async () => {
  if (copy) {
    await rm(copy, { force: true, recursive: true });
  }
});

test("eve exposes only the intended root and specialist tools", async () => {
  const { stdout } = await run(
    process.execPath,
    ["node_modules/eve/bin/eve.js", "info", "--json"],
    { cwd: copy, env: { ...process.env, EVE_MOCK_MODEL: "1" } }
  );
  const info = JSON.parse(stdout);
  assert.equal(info.status, "ready");
  assert.deepEqual(info.tools.sort(), [
    "agent",
    "check_style",
    "delete_asset",
    "detect_surface",
    "download_asset",
    "get_asset_info",
    "list_assets",
    "read_file",
    "research",
    "review",
    "upload_asset",
    "web_fetch",
    "web_search",
  ]);
  assert.deepEqual(info.subagents.sort(), ["researcher", "reviewer"]);
  const { researcher, reviewer } = info.toolInputSchemas.subagents;
  assert.deepEqual(Object.keys(researcher), ["web_fetch"]);
  assert.deepEqual(Object.keys(reviewer), ["get_surface_rubric"]);
  assert.equal(search.provider, "parallel");
});

test("sync:shared leaves committed references and generated modules unchanged", async () => {
  await run(process.execPath, ["scripts/sync-shared.mjs"], { cwd: copy });
  const files = await readdir(join(copy, "agent"), {
    recursive: true,
    withFileTypes: true,
  });
  await Promise.all(
    files
      .filter((file) => file.isFile())
      .map(async (file) => {
        const path = relative(copy, join(file.parentPath, file.name));
        const [synced, original] = await Promise.all([
          readFile(join(copy, path)),
          readFile(join(root, path)),
        ]);
        assert.ok(
          synced.equals(original),
          `${path} is stale; run pnpm sync:shared`
        );
      })
  );
});
