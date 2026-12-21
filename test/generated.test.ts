import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { Ampost, DEPRECATED_METHODS, OPERATIONS, VERSION } from "../src/index.js";
import type { PostsDeleteResponse, PostsDiscardResponse } from "../src/index.js";
import { json, mockClient } from "./helpers.js";

const spec = JSON.parse(readFileSync(new URL("../openapi.json", import.meta.url), "utf8"));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

describe("generated layer", () => {
  it("has a client method for every operation in openapi.json", () => {
    const client = new Ampost({ apiKey: "k" }) as unknown as Record<string, Record<string, unknown>>;
    const inSpec = Object.values(spec.paths).flatMap((item) =>
      Object.values(item as Record<string, { operationId?: string }>).map((op) => op.operationId).filter(Boolean),
    );
    assert.deepEqual(OPERATIONS.map((op) => op.operationId).sort(), inSpec.sort());
    for (const op of OPERATIONS) {
      assert.equal(typeof client[op.resource]?.[op.method], "function", `${op.operationId} -> ${op.resource}.${op.method}`);
    }
  });

  it("marks exactly the operations that take Idempotency-Key", () => {
    for (const op of OPERATIONS) {
      const parameters = spec.paths[op.path][op.httpMethod.toLowerCase()].parameters ?? [];
      const takesKey = parameters.some((p: { name: string }) => p.name === "Idempotency-Key");
      assert.equal(op.idempotent, takesKey, op.operationId);
    }
  });

  it("keeps a deprecated method for every x-former-operation-ids entry", () => {
    const client = new Ampost({ apiKey: "k" }) as unknown as Record<string, Record<string, unknown>>;
    const formers = Object.values(spec.paths).flatMap((item) =>
      Object.values(item as Record<string, { operationId: string; "x-former-operation-ids"?: string[] }>).flatMap((op) =>
        (op["x-former-operation-ids"] ?? []).map((former) => [former, op.operationId]),
      ),
    );
    assert.deepEqual(
      DEPRECATED_METHODS.map((m) => [m.formerOperationId, m.operationId]).sort(),
      formers.sort(),
    );
    for (const m of DEPRECATED_METHODS) {
      assert.equal(typeof client[m.resource]?.[m.method], "function", `${m.formerOperationId} -> ${m.resource}.${m.method}`);
    }
  });

  it("posts.delete() is a deprecated alias of posts.discard() with the same request", async () => {
    const discarded = { id: "p1", status: "discarded" };
    const { client, calls } = mockClient([json(200, discarded), json(200, discarded)]);
    const viaDiscard: PostsDiscardResponse = await client.posts.discard("p1");
    const viaDelete: PostsDeleteResponse = await client.posts.delete("p1");
    assert.deepEqual(viaDelete, viaDiscard);
    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.equal(call.method, "DELETE");
      assert.equal(call.url.pathname, "/api/posts/p1");
    }
  });

  it("keeps VERSION equal to package.json", () => {
    assert.equal(VERSION, pkg.version);
  });
});
