import "./setup.js";
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDelegation,
  createInMemoryDelegationRepository,
  listReceivedDelegations,
  listSentDelegations,
  revokeDelegation,
} from "../src/modules/delegation/delegation.service.js";
import { DomainError } from "../src/lib/errors.js";

test("Delegation Service: successfully delegates a session to a colleague (.edu.vn)", async () => {
  const repo = createInMemoryDelegationRepository();
  const result = await createDelegation(
    1,
    "host@hcmut.edu.vn",
    {
      sessionId: 101,
      receiverEmail: "colleague@hcmut.edu.vn",
      durationHours: 4,
    },
    repo
  );

  assert.equal(result.receiverEmail, "colleague@hcmut.edu.vn");
  assert.equal(result.status, "ACCEPTED");
  assert.equal(result.durationHours, 4);
  assert.ok(result.id > 0);
  assert.ok(new Date(result.delegatedUntil).getTime() > Date.now());
});

test("Delegation Service: supports delegating a saved templateId", async () => {
  const repo = createInMemoryDelegationRepository();
  const result = await createDelegation(
    1,
    "host@hcmut.edu.vn",
    {
      templateId: 12,
      receiverEmail: "substitute@hcmut.edu.vn",
      durationHours: 6,
    },
    repo
  );

  assert.equal(result.templateId, 12);
  assert.equal(result.sessionId, null);
  const sent = await listSentDelegations(1, repo);
  assert.equal(sent.length, 1);
});

test("Delegation Service: rejects self-delegation", async () => {
  const repo = createInMemoryDelegationRepository();
  await assert.rejects(
    async () => {
      await createDelegation(
        1,
        "lecturer@hcmut.edu.vn",
        {
          sessionId: 101,
          receiverEmail: "lecturer@hcmut.edu.vn",
          durationHours: 2,
        },
        repo
      );
    },
    (err: unknown) => {
      assert.ok(err instanceof DomainError);
      assert.equal(err.code, "DELEGATION_NOT_ALLOWED");
      return true;
    }
  );
});

test("Delegation Service: rejects invalid email domains (non-edu)", async () => {
  const repo = createInMemoryDelegationRepository();
  await assert.rejects(
    async () => {
      await createDelegation(
        1,
        "lecturer@hcmut.edu.vn",
        {
          sessionId: 101,
          receiverEmail: "attacker@gmail.com",
          durationHours: 4,
        },
        repo
      );
    },
    (err: unknown) => {
      assert.ok(err instanceof Error);
      return true;
    }
  );
});

test("Delegation Service: receiver sees delegated session in their list", async () => {
  const repo = createInMemoryDelegationRepository();
  await createDelegation(
    1,
    "host1@hcmut.edu.vn",
    {
      sessionId: 201,
      receiverEmail: "substitute@hcmut.edu.vn",
      durationHours: 4,
    },
    repo
  );

  const list = await listReceivedDelegations("substitute@hcmut.edu.vn", undefined, repo);
  assert.equal(list.length, 1);
  assert.equal(list[0].sessionId, 201);
  assert.equal(list[0].receiverEmail, "substitute@hcmut.edu.vn");
});

test("Delegation Service: revokes delegation successfully and blocks unauthorized revoker", async () => {
  const repo = createInMemoryDelegationRepository();
  const created = await createDelegation(
    1,
    "host1@hcmut.edu.vn",
    {
      sessionId: 301,
      receiverEmail: "substitute@hcmut.edu.vn",
      durationHours: 4,
    },
    repo
  );

  await assert.rejects(
    async () => {
      await revokeDelegation(99, "intruder@hcmut.edu.vn", created.id, repo);
    },
    (err: unknown) => {
      assert.ok(err instanceof DomainError);
      assert.equal(err.code, "FORBIDDEN");
      return true;
    }
  );

  const revoked = await revokeDelegation(1, "host1@hcmut.edu.vn", created.id, repo);
  assert.equal(revoked.status, "REVOKED");

  const list = await listReceivedDelegations("substitute@hcmut.edu.vn", undefined, repo);
  assert.equal(list.length, 0);
});
