/**
 * user-provisioning.ts
 *
 * Makes an account created through the admin panel immediately usable in
 * LibreChat.
 *
 * Why this exists: LibreChat is deployed without an email provider
 * (`checkEmailConfig()` is false), so a user inserted with
 * `emailVerified: false` can never verify — there is no mail transport, and
 * the "Resend Email" button on the login page has nothing to send with.
 * LibreChat's local login strategy then rejects the account with
 * "Email not verified". Accounts created by a parent through the admin panel
 * are already trusted, so they are created verified.
 *
 * On top of the verified flag this module:
 *   - gives a new child their daily budget straight away (the same `$max`
 *     top-up the midnight cron performs) so they can chat today,
 *   - creates the `balance_state` record the budget helpers expect,
 *   - grants read/use access to the six presets, mirroring the grants the
 *     existing children hold.
 */

import { ObjectId, type Db } from "mongodb";
import { ensureBalanceState, topUpAdminBudget, topUpDailyBudget } from "@/lib/budget";

/**
 * The six presets, by their stable LibreChat `id` field (not the Mongo
 * `_id`, which is deployment-specific). Their Mongo `_id` is resolved from
 * the `agents` collection at grant time.
 */
export const PRESET_AGENT_IDS = [
  "agent_wxgt6su7d3pcosiil3", // LibreChat Friendly Tutor
  "agent_y4w1cvoyg77p9thed9", // LibreChat Casual Buddy
  "agent_64q6z5s57552cpgl0hr", // LibreChat Balanced Helper
  "agent_aiv99mzvdzquym6y89k", // LibreChat Standard Formal
  "agent_kidschat_drawing_1775634945891", // Drawing Studio
  "agent_kidschat_imagesearch_1776667852767", // Image Search
] as const;

/** Read/use permission bits — the same value the existing children hold. */
const AGENT_VIEWER_PERM_BITS = 1;

interface AgentDoc {
  _id: ObjectId;
  id: string;
}

interface AccessRoleDoc {
  _id: ObjectId;
  accessRoleId: string;
}

/**
 * Converts a string id to an ObjectId, or undefined when it is not a valid
 * ObjectId. `grantedBy` comes from the admin's session id, which is not
 * guaranteed to be a Mongo id.
 */
function toObjectIdOrUndefined(value: string): ObjectId | undefined {
  try {
    return new ObjectId(value);
  } catch {
    return undefined;
  }
}

/**
 * Resolves the `agent_viewer` access role id used by the existing child
 * grants. Returns null when the role is absent, in which case the grant is
 * written without a roleId (still a valid read/use grant).
 */
async function resolveAgentViewerRoleId(db: Db): Promise<ObjectId | null> {
  const role = await db
    .collection<AccessRoleDoc>("accessroles")
    .findOne({ accessRoleId: "agent_viewer" });
  return role?._id ?? null;
}

/**
 * Grants the given user read/use access to the six presets.
 *
 * Idempotent: an existing grant for the same (principal, resource) is left
 * alone, so re-provisioning a user does not create duplicate rows.
 *
 * Returns the number of grants inserted.
 */
export async function grantPresetAccess(
  userId: string,
  db: Db,
  grantedBy?: string
): Promise<number> {
  const principalId = new ObjectId(userId);
  const agents = await db
    .collection<AgentDoc>("agents")
    .find({ id: { $in: [...PRESET_AGENT_IDS] } })
    .toArray();

  if (agents.length === 0) return 0;

  const roleId = await resolveAgentViewerRoleId(db);
  const acl = db.collection("aclentries");

  let inserted = 0;
  for (const agent of agents) {
    const existing = await acl.findOne({
      principalType: "user",
      principalId,
      resourceType: "agent",
      resourceId: agent._id,
    });
    if (existing) continue;

    const now = new Date();
    const grantedById = grantedBy ? toObjectIdOrUndefined(grantedBy) : undefined;

    await acl.insertOne({
      principalType: "user",
      principalId,
      principalModel: "User",
      resourceType: "agent",
      resourceId: agent._id,
      permBits: AGENT_VIEWER_PERM_BITS,
      ...(roleId ? { roleId } : {}),
      ...(grantedById ? { grantedBy: grantedById } : {}),
      grantedAt: now,
      createdAt: now,
      updatedAt: now,
    } as never);
    inserted++;
  }

  return inserted;
}

export interface ProvisionedUser {
  userId: string;
  role: "ADMIN" | "USER";
}

/**
 * Provisions an account so it works immediately in LibreChat.
 *
 * - `balance_state` record created (idempotent)
 * - daily budget topped up for a child, flat admin ceiling for a parent
 * - preset access granted for a child
 */
export async function provisionAccount(
  { userId, role }: ProvisionedUser,
  db: Db,
  grantedBy?: string
): Promise<void> {
  if (role === "ADMIN") {
    await topUpAdminBudget(userId, db);
    return;
  }

  await ensureBalanceState(userId, db);
  await topUpDailyBudget(userId, db);
  await grantPresetAccess(userId, db, grantedBy);
}
