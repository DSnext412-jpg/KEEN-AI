import type { Request, Response, NextFunction } from "express";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq, and, gt } from "drizzle-orm";
import { Router } from "express";
import { getDb, accounts, authSessions, userProfiles } from "./db.js";

const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,24}$/;
const PASSWORD_MIN_LENGTH = 10;
const legacyUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
const legacyAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
const legacyAuth = legacyUrl && legacyAnonKey
  ? createClient(legacyUrl, legacyAnonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  : null;

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      username?: string;
      displayName?: string | null;
      authTokenHash?: string;
    }
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const derived = await scrypt(password, salt, 64) as Buffer;
  return { salt, hash: derived.toString("hex") };
}

async function verifyPassword(password: string, salt: string, expected: string): Promise<boolean> {
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expectedBuffer = Buffer.from(expected, "hex");
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}

function validCredentials(username: unknown, password: unknown): username is string {
  return typeof username === "string" && USERNAME_PATTERN.test(username.trim()) &&
    typeof password === "string" && password.length >= PASSWORD_MIN_LENGTH && password.length <= 128;
}

function publicUser(account: { userId: string; username: string; displayName?: string | null }) {
  return { id: account.userId, username: account.username, displayName: account.displayName ?? null };
}

async function issueSession(account: { userId: string; username: string; displayName?: string | null }) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await getDb().insert(authSessions).values({
    tokenHash: hashToken(token),
    userId: account.userId,
    expiresAt,
  });
  return { token, expiresAt: expiresAt.toISOString(), user: publicUser(account) };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length > 256) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const tokenHash = hashToken(token);
    const [session] = await getDb()
      .select({
        userId: accounts.userId,
        username: accounts.username,
        displayName: accounts.displayName,
      })
      .from(authSessions)
      .innerJoin(accounts, eq(authSessions.userId, accounts.userId))
      .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, new Date())));
    if (!session) {
      res.status(401).json({ error: "Session expired. Please sign in again." });
      return;
    }
    req.userId = session.userId;
    req.username = session.username;
    req.displayName = session.displayName;
    req.authTokenHash = tokenHash;
    next();
  } catch (error) {
    console.error("[auth] session validation failed:", error);
    res.status(500).json({ error: "Authentication temporarily unavailable" });
  }
}

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password = req.body?.password;
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 80) : "";
  if (!validCredentials(username, password)) {
    res.status(400).json({ error: "Use a 3–24 character username (letters, numbers, dot, dash or underscore) and a password of at least 10 characters." });
    return;
  }

  try {
    const normalizedUsername = username.toLowerCase();
    const { salt, hash } = await hashPassword(password as string);
    const userId = randomBytes(16).toString("hex");
    const [account] = await getDb().insert(accounts).values({
      userId,
      username: normalizedUsername,
      passwordSalt: salt,
      passwordHash: hash,
      displayName: displayName || null,
    }).onConflictDoNothing({ target: accounts.username }).returning({
      userId: accounts.userId,
      username: accounts.username,
      displayName: accounts.displayName,
    });
    if (!account) {
      res.status(409).json({ error: "That username is already taken." });
      return;
    }
    await getDb().insert(userProfiles).values({
      userId,
      displayName: displayName || username,
    }).onConflictDoNothing();
    res.status(201).json(await issueSession(account));
  } catch (error) {
    console.error("[auth] registration failed:", error);
    res.status(500).json({ error: "Could not create your account. Please try again." });
  }
});

authRouter.post("/login", async (req, res) => {
  const username = typeof req.body?.username === "string" ? req.body.username.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!username || typeof password !== "string" || password.length > 128) {
    res.status(400).json({ error: "Enter your username and password." });
    return;
  }

  try {
    const [account] = await getDb().select().from(accounts).where(eq(accounts.username, username)).limit(1);
    // Use a dummy scrypt operation for unknown usernames to reduce account-enumeration timing differences.
    const ok = account
      ? await verifyPassword(password, account.passwordSalt, account.passwordHash)
      : await verifyPassword(password, "00112233445566778899aabbccddeeff", "00".repeat(64));
    if (!account || !ok) {
      res.status(401).json({ error: "Incorrect username or password." });
      return;
    }
    res.json(await issueSession(account));
  } catch (error) {
    console.error("[auth] login failed:", error);
    res.status(500).json({ error: "Sign in is temporarily unavailable." });
  }
});

authRouter.post("/link-existing", async (req, res) => {
  const header = req.headers.authorization ?? "";
  const legacyToken = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password = req.body?.password;
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 80) : "";
  if (!legacyToken || !legacyAuth) {
    res.status(401).json({ error: "Sign in to your existing KEEN AI account to link it." });
    return;
  }
  if (!validCredentials(username, password)) {
    res.status(400).json({ error: "Choose a valid username and a password of at least 10 characters." });
    return;
  }

  try {
    const { data, error } = await legacyAuth.auth.getUser(legacyToken);
    if (error || !data.user) {
      res.status(401).json({ error: "Your existing session is invalid. Sign in to your old account again." });
      return;
    }
    const userId = data.user.id;
    const normalizedUsername = username.toLowerCase();
    const { salt, hash } = await hashPassword(password as string);
    const [account] = await getDb().insert(accounts).values({
      userId,
      username: normalizedUsername,
      passwordSalt: salt,
      passwordHash: hash,
      displayName: displayName || (typeof data.user.user_metadata?.display_name === "string" ? data.user.user_metadata.display_name : null),
    }).onConflictDoNothing().returning({
      userId: accounts.userId,
      username: accounts.username,
      displayName: accounts.displayName,
    });
    if (!account) {
      const [existing] = await getDb().select({ userId: accounts.userId }).from(accounts)
        .where(eq(accounts.userId, userId)).limit(1);
      res.status(existing ? 409 : 409).json({
        error: existing ? "This account has already been linked. Sign in with its username." : "That username is already taken.",
      });
      return;
    }
    res.status(201).json(await issueSession(account));
  } catch (error) {
    console.error("[auth] legacy account linking failed:", error);
    res.status(500).json({ error: "Could not link this account. Please try again." });
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: { id: req.userId, username: req.username, displayName: req.displayName ?? null } });
});

authRouter.post("/logout", requireAuth, async (req, res) => {
  try {
    if (req.authTokenHash) {
      await getDb().delete(authSessions).where(eq(authSessions.tokenHash, req.authTokenHash));
    }
    res.status(204).end();
  } catch (error) {
    console.error("[auth] logout failed:", error);
    res.status(500).json({ error: "Could not sign out cleanly." });
  }
});
