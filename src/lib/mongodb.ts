import { MongoClient, type Db, type Document } from "mongodb";
import { attachDatabasePool } from "@vercel/functions";

const dbName = (process.env.MONGODB_DB_NAME || "sse_apk").trim();

declare global {
  // eslint-disable-next-line no-var
  var _sseApkMongoClient: MongoClient | undefined;
  // eslint-disable-next-line no-var
  var _sseApkMongoPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var _sseApkIndexesStarted: boolean | undefined;
}

function getNormalizedMongoUri(): string | null {
  const raw = (process.env.MONGODB_URI || "")
    .trim()
    .replace(/^MONGODB_URI=/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();

  if (!raw || !/^mongodb(\+srv)?:\/\//i.test(raw)) {
    return null;
  }
  return raw;
}

export function isMongoConfigured(): boolean {
  return Boolean(getNormalizedMongoUri());
}

function getOrCreateClient(): MongoClient {
  if (!globalThis._sseApkMongoClient) {
    const uri = getNormalizedMongoUri();
    if (!uri) {
      throw new Error(
        'MONGODB_URI is not configured or does not start with "mongodb://" or "mongodb+srv://".'
      );
    }
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 15_000,
      serverSelectionTimeoutMS: 12_000,
      connectTimeoutMS: 10_000,
      socketTimeoutMS: 25_000,
      appName: "SSE-APK-Web",
    });
    attachDatabasePool(client);
    globalThis._sseApkMongoClient = client;
  }
  return globalThis._sseApkMongoClient;
}

export async function getMongoClient(): Promise<MongoClient> {
  const client = getOrCreateClient();
  if (!globalThis._sseApkMongoPromise) {
    globalThis._sseApkMongoPromise = client.connect().catch((err) => {
      globalThis._sseApkMongoPromise = undefined;
      throw err;
    });
  }
  return globalThis._sseApkMongoPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(dbName);
}

function ensureIndexesBackground(db: Db): void {
  if (globalThis._sseApkIndexesStarted) return;
  globalThis._sseApkIndexesStarted = true;
  void Promise.all([
    db.collection("apk_apps").createIndex({ slug: 1 }, { unique: true }).catch(() => {}),
    db.collection("apk_apps").createIndex({ published: 1, approvalStatus: 1, sortOrder: 1 }).catch(() => {}),
    db.collection("apk_apps").createIndex({ availablePlatforms: 1 }).catch(() => {}),
    db.collection("apk_apps").createIndex({ organizationSlug: 1 }).catch(() => {}),
    db.collection("apk_apps").createIndex({ ownerUserId: 1 }).catch(() => {}),
    db.collection("apk_developer_orgs").createIndex({ slug: 1 }, { unique: true }).catch(() => {}),
    db.collection("apk_developer_orgs").createIndex({ ownerUserId: 1 }).catch(() => {}),
    db.collection("apk_download_logs").createIndex({ userId: 1, downloadedAt: -1 }).catch(() => {}),
    db.collection("apk_download_logs").createIndex({ appSlug: 1, downloadedAt: -1 }).catch(() => {}),
  ]);
}

export async function getApkCollections() {
  const db = await getDb();
  ensureIndexesBackground(db);
  return {
    db,
    apps: db.collection<Document>("apk_apps"),
    developerOrgs: db.collection<Document>("apk_developer_orgs"),
    downloadLogs: db.collection<Document>("apk_download_logs"),
  };
}
