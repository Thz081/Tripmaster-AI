import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, sessions, Session } from "../drizzle/schema";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

/**
 * Get user by Email or Username (for Local Auth)
 */
export async function getUserByEmailOrUsername(identifier: string) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const result = await db
    .select()
    .from(users)
    .where(or(eq(users.email, identifier), eq(users.username, identifier)))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user;
}

export async function createUserLocal(user: InsertUser) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const result = await db.insert(users).values({
    ...user,
    lastSignedIn: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  
  return result[0].insertId;
}

export async function updateUserResetToken(userId: number, token: string | null, expiry: Date | null) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await db.update(users).set({
    resetToken: token,
    resetTokenExpiry: expiry,
    updatedAt: new Date()
  }).where(eq(users.id, userId));
}

export async function getUserByResetToken(token: string) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const result = await db.select().from(users).where(eq(users.resetToken, token)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

/** Troca a senha e gasta o link na mesma instrução. Devolve false se já foi usado. */
export async function updatePasswordByResetToken(
  tokenHash: string,
  passwordHash: string
): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const [result] = await db
    .update(users)
    .set({
      password: passwordHash,
      sessionVersion: sql`${users.sessionVersion} + 1`,
      resetToken: null,
      resetTokenExpiry: null,
      updatedAt: new Date(),
    })
    .where(
      and(eq(users.resetToken, tokenHash), gt(users.resetTokenExpiry, new Date()))
    );
  return result.affectedRows > 0;
}

/**
 * Create a new travel planning session
 */
export async function createSession(
  userId: number,
  inputText: string
): Promise<string> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const sessionId = crypto.randomUUID();
  const now = new Date();

  await db.insert(sessions).values({
    id: sessionId,
    userId,
    inputText,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  });

  return sessionId;
}

/**
 * Cria o roteiro se a pessoa não tiver outro em andamento.
 * O bloqueio na linha do usuário evita dois pedidos simultâneos.
 */
export async function createSessionIfIdle(
  userId: number,
  inputText: string
): Promise<string | null> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  return db.transaction(async tx => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    const [emAndamento] = await tx
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          inArray(sessions.status, ["pending", "processing"])
        )
      )
      .limit(1);
    if (emAndamento) return null;

    const id = crypto.randomUUID();
    await tx.insert(sessions).values({ id, userId, inputText });
    return id;
  });
}

/**
 * Get a session by ID
 */
export async function getSessionById(sessionId: string): Promise<Session | undefined> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const result = await db
    .select()
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

/**
 * Get all sessions for a user
 */
export async function getUserSessions(userId: number) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  // Sem o contexto e o roteiro, que pesam e só aparecem ao abrir
  return db
    .select({
      sessionId: sessions.id,
      inputText: sessions.inputText,
      status: sessions.status,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .where(eq(sessions.userId, userId))
    .orderBy(desc(sessions.createdAt));
}

/**
 * Muda a situação e a etapa. Devolve false se o roteiro não existe mais.
 */
export async function updateSessionStatus(
  sessionId: string,
  status: "pending" | "processing" | "completed" | "error",
  currentAgent?: string
): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const updateData: any = {
    status,
    updatedAt: new Date(),
  };

  if (currentAgent) {
    updateData.currentAgent = currentAgent;
  }

  if (status === "completed") {
    updateData.completedAt = new Date();
  }

  const [result] = await db
    .update(sessions)
    .set(updateData)
    .where(eq(sessions.id, sessionId));
  return result.affectedRows > 0;
}

/**
 * Update session context (accumulated data from agents)
 */
export async function updateSessionContext(
  sessionId: string,
  context: Record<string, any>
): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(sessions)
    .set({
      context,
      updatedAt: new Date(),
    })
    .where(eq(sessions.id, sessionId));
}

/**
 * Update session result (final travel plan)
 */
export async function updateSessionResult(
  sessionId: string,
  result: string
): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(sessions)
    .set({
      result,
      updatedAt: new Date(),
    })
    .where(eq(sessions.id, sessionId));
}

/**
 * Update session error
 */
export async function updateSessionError(
  sessionId: string,
  errorMessage: string
): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(sessions)
    .set({
      status: "error",
      errorMessage,
      updatedAt: new Date(),
    })
    .where(eq(sessions.id, sessionId));
}

/**
 * Encerra roteiros que ficaram pela metade quando o servidor parou.
 * A geração roda na memória, então nada os retomaria.
 */
export async function markInterruptedSessions(): Promise<number> {
  const db = await getDb();
  if (!db) return 0;

  const [result] = await db
    .update(sessions)
    .set({
      status: "error",
      errorMessage: "A geração foi interrompida. Tente de novo.",
    })
    .where(inArray(sessions.status, ["pending", "processing"]));
  return result.affectedRows;
}

/**
 * Delete a session by ID
 */
export async function deleteSession(sessionId: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .delete(sessions)
    .where(eq(sessions.id, sessionId));
}
