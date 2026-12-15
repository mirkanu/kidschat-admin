import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getMongoClient } from "@/lib/mongodb";
import { provisionAccount } from "@/lib/user-provisioning";
import bcryptjs from "bcryptjs";

export interface NotificationPrefs {
  safetyAlerts: boolean;
  weeklyDigest: boolean;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "USER";
  lastActive: string | null;
  createdAt: string;
  notification_prefs?: NotificationPrefs;
}

export async function GET() {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const client = await getMongoClient();
  const db = client.db("test");

  const rawUsers = await db
    .collection("users")
    .find({}, { projection: { password: 0 } })
    .sort({ createdAt: -1 })
    .toArray();

  const users: UserSummary[] = rawUsers.map((u) => ({
    id: u._id.toString(),
    name: u.name ?? "",
    email: u.email ?? "",
    role: u.role ?? "USER",
    lastActive: u.updatedAt ? new Date(u.updatedAt).toISOString() : null,
    createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : new Date().toISOString(),
    notification_prefs: u.notification_prefs as NotificationPrefs | undefined,
  }));

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { name, email, password, role } = body;

  if (!name || !email || !password || !role) {
    return NextResponse.json({ error: "All fields are required" }, { status: 400 });
  }

  if (role !== "ADMIN" && role !== "USER") {
    return NextResponse.json({ error: "Role must be ADMIN or USER" }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = client.db("test");

  const existing = await db.collection("users").findOne({ email: email.toLowerCase() });
  if (existing) {
    return NextResponse.json({ error: "Email already in use" }, { status: 409 });
  }

  const hashedPassword = await bcryptjs.hash(password, 12);
  const now = new Date();

  const result = await db.collection("users").insertOne({
    name,
    email: email.toLowerCase(),
    username: email.split("@")[0],
    password: hashedPassword,
    role,
    // Accounts created by a parent through the admin panel are trusted, and
    // LibreChat is deployed without an email provider — so there is no mail
    // transport to verify them with. Verified on creation; see
    // src/lib/user-provisioning.ts.
    emailVerified: true,
    provider: "local",
    createdAt: now,
    updatedAt: now,
  });

  const userId = result.insertedId.toString();

  // Give the account its budget and preset access now, rather than waiting
  // for the midnight cron. Best-effort: the account is already created, so a
  // provisioning failure must not lose it.
  try {
    await provisionAccount(
      { userId, role: role as "ADMIN" | "USER" },
      db,
      session.user?.id
    );
  } catch (err) {
    console.error("[users] provisioning failed for", userId, err);
  }

  return NextResponse.json(
    {
      user: {
        id: userId,
        name,
        email: email.toLowerCase(),
        role,
      },
    },
    { status: 201 }
  );
}
