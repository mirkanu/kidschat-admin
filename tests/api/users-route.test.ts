/**
 * Unit tests for POST /api/users — the admin panel's account creation route.
 *
 * Verifies the fix for the "account can never verify" defect:
 * - the user document is written with `emailVerified: true` and
 *   `provider: "local"` (LibreChat is deployed without an email provider, so
 *   there is no mail transport to verify an account with)
 * - a child account is provisioned: daily budget topped up, `balance_state`
 *   created, preset access granted
 * - a parent account is provisioned with the flat admin ceiling
 * - a provisioning failure does not lose the created account
 *
 * Mocks: @/auth (admin session), @/lib/mongodb (in-memory doubles),
 * @/lib/budget (the real budget module talks to Mongo, so it is stubbed).
 */

import { describe, it, expect, jest, beforeEach } from "@jest/globals";

const mockInsertOne = jest.fn();
const mockFindOne = jest.fn();
const mockCollection = jest.fn();
const mockDb = jest.fn();
const mockGetMongoClient = jest.fn();

const mockEnsureBalanceState = jest.fn();
const mockTopUpDailyBudget = jest.fn();
const mockTopUpAdminBudget = jest.fn();
const mockGrantPresetAccess = jest.fn();

const USER_ID = "6b219d576a47290183b0d5ac";

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/users route", () => {
  let POST: (req: Request) => Promise<Response>;

  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();

    mockInsertOne.mockResolvedValue({ insertedId: { toString: () => USER_ID } });
    mockFindOne.mockResolvedValue(null); // no existing user with that email
    mockCollection.mockReturnValue({
      insertOne: mockInsertOne,
      findOne: mockFindOne,
    });
    mockDb.mockReturnValue({ collection: mockCollection });
    mockGetMongoClient.mockResolvedValue({ db: mockDb });

    jest.mock("@/auth", () => ({
      auth: jest.fn().mockResolvedValue({ user: { id: "69cfd4edf4044c9e5e4c039a", role: "ADMIN" } }),
    }));
    jest.mock("@/lib/mongodb", () => ({
      __esModule: true,
      default: mockGetMongoClient,
      getMongoClient: mockGetMongoClient,
    }));
    jest.mock("@/lib/budget", () => ({
      ensureBalanceState: mockEnsureBalanceState,
      topUpDailyBudget: mockTopUpDailyBudget,
      topUpAdminBudget: mockTopUpAdminBudget,
    }));
    jest.mock("@/lib/user-provisioning", () => ({
      provisionAccount: jest.fn(async ({ userId, role }: { userId: string; role: string }) => {
        if (role === "ADMIN") {
          await mockTopUpAdminBudget(userId, {});
        } else {
          await mockEnsureBalanceState(userId, {});
          await mockTopUpDailyBudget(userId, {});
          await mockGrantPresetAccess(userId, {});
        }
      }),
    }));

    const mod = await import("@/app/api/users/route");
    POST = mod.POST;
  });

  it("creates the user with emailVerified true and provider local", async () => {
    const res = await POST(
      makeRequest({ name: "Felicity Kuhs", email: "felicitykuhs@icloud.com", password: "pw", role: "USER" })
    );

    expect(res.status).toBe(201);
    const inserted = mockInsertOne.mock.calls[0][0];
    expect(inserted.emailVerified).toBe(true);
    expect(inserted.provider).toBe("local");
    expect(inserted.email).toBe("felicitykuhs@icloud.com");
    expect(inserted.role).toBe("USER");
  });

  it("provisions a child with a daily budget, balance state and preset access", async () => {
    await POST(
      makeRequest({ name: "Felicity Kuhs", email: "felicitykuhs@icloud.com", password: "pw", role: "USER" })
    );

    expect(mockEnsureBalanceState).toHaveBeenCalledWith(USER_ID, expect.anything());
    expect(mockTopUpDailyBudget).toHaveBeenCalledWith(USER_ID, expect.anything());
    expect(mockGrantPresetAccess).toHaveBeenCalledWith(USER_ID, expect.anything());
    expect(mockTopUpAdminBudget).not.toHaveBeenCalled();
  });

  it("provisions a parent with the flat admin ceiling and no preset grants", async () => {
    await POST(
      makeRequest({ name: "A Parent", email: "parent@example.com", password: "pw", role: "ADMIN" })
    );

    expect(mockTopUpAdminBudget).toHaveBeenCalledWith(USER_ID, expect.anything());
    expect(mockGrantPresetAccess).not.toHaveBeenCalled();
  });

  it("still returns the created account when provisioning fails", async () => {
    jest.doMock("@/lib/user-provisioning", () => ({
      provisionAccount: jest.fn().mockRejectedValue(new Error("mongo down")),
    }));
    const mod = await import("@/app/api/users/route");
    const res = await mod.POST(
      makeRequest({ name: "Felicity Kuhs", email: "felicitykuhs@icloud.com", password: "pw", role: "USER" })
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user.id).toBe(USER_ID);
  });

  it("rejects a duplicate email with 409 and creates nothing", async () => {
    mockFindOne.mockResolvedValue({ email: "felicitykuhs@icloud.com" });
    const res = await POST(
      makeRequest({ name: "Felicity Kuhs", email: "felicitykuhs@icloud.com", password: "pw", role: "USER" })
    );

    expect(res.status).toBe(409);
    expect(mockInsertOne).not.toHaveBeenCalled();
  });
});
