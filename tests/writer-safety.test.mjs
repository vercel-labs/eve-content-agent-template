import assert from "node:assert/strict";
import { test } from "node:test";
import notion from "../agent/connections/notion.ts";
import preferences from "../agent/memory/preferences.ts";

test("Notion uses writer credentials and requires approval to create pages", async () => {
  assert.equal(notion.auth.principalType, "user");
  assert.equal(
    await notion.approval({ toolName: "notion__notion-create-pages" }),
    "user-approval"
  );
});

for (const toolName of ["notion__notion-search", "notion__notion-fetch"]) {
  test(`${toolName} reads without an approval prompt`, async () => {
    assert.equal(await notion.approval({ toolName }), "not-applicable");
  });
}

const writer = (principalId, issuer = "T-acme") => ({
  attributes: {},
  authenticator: "slack",
  issuer,
  principalId,
  principalType: "user",
});

const scope = (current) =>
  preferences.scope({ session: { auth: { current } } });

test("preferences follow one writer across sessions, not across writers or workspaces", () => {
  const alice = scope(writer("U1"));
  assert.ok(alice);
  assert.deepEqual(scope(writer("U1")), alice);
  assert.notDeepEqual(scope(writer("U2")), alice);
  assert.notDeepEqual(scope(writer("U1", "T-other")), alice);
});

test("preferences are off without a signed-in writer", () => {
  assert.equal(scope(null), null);
  for (const principalType of ["app", "service", "anonymous", "local-dev"]) {
    assert.equal(scope({ ...writer("U1"), principalType }), null);
  }
});
