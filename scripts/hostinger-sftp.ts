import fs from "fs";
import path from "path";
import zlib from "zlib";
import SftpClient from "ssh2-sftp-client";

export interface HostingerSftpConfig {
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  privateKey?: string;
  remotePath?: string;
  enabled?: boolean;
}

export interface UploadResult {
  localFile: string;
  remoteFile: string;
  localSize: number;
  remoteSize: number;
  verified: boolean;
}

export function parseHostingerSftpConfig(
  env: Record<string, string | undefined> = process.env,
): HostingerSftpConfig | null {
  const host = env.HOSTINGER_SFTP_HOST?.trim();
  const username = env.HOSTINGER_SFTP_USER?.trim() || env.HOSTINGER_SFTP_USERNAME?.trim();
  const password = env.HOSTINGER_SFTP_PASS?.trim() || env.HOSTINGER_SFTP_PASSWORD?.trim();
  const privateKey = env.HOSTINGER_SFTP_PRIVATE_KEY?.trim();
  const remotePath = env.HOSTINGER_SFTP_PATH?.trim() || "/backups";
  const port = env.HOSTINGER_SFTP_PORT ? parseInt(env.HOSTINGER_SFTP_PORT, 10) : 65002;
  const enabledStr = env.HOSTINGER_SFTP_ENABLED?.trim();
  const enabled = enabledStr ? enabledStr.toLowerCase() !== "false" && enabledStr !== "0" : Boolean(host && username);

  if (!enabled || !host || !username) {
    return null;
  }

  return {
    host,
    port,
    username,
    password,
    privateKey,
    remotePath,
    enabled: true,
  };
}

/**
 * Compresses a raw file using Gzip compression.
 * Returns the path to the resulting `.gz` file.
 */
export async function compressFileGzip(sourcePath: string): Promise<string> {
  const targetPath = `${sourcePath}.gz`;
  return new Promise((resolve, reject) => {
    const readStream = fs.createReadStream(sourcePath);
    const writeStream = fs.createWriteStream(targetPath);
    const gzip = zlib.createGzip({ level: 9 });

    readStream
      .pipe(gzip)
      .pipe(writeStream)
      .on("finish", () => resolve(targetPath))
      .on("error", (err) => reject(err));
  });
}

/**
 * Uploads a file via SFTP and verifies that remote size matches local size.
 */
export async function uploadAndVerifySftpFile(
  sftp: SftpClient,
  localFilePath: string,
  remoteDirectory: string,
): Promise<UploadResult> {
  if (!fs.existsSync(localFilePath)) {
    throw new Error(`Local file does not exist: ${localFilePath}`);
  }

  const fileName = path.basename(localFilePath);
  const remoteFilePath = `${remoteDirectory.replace(/\/+$/, "")}/${fileName}`;
  const localStat = fs.statSync(localFilePath);

  // Ensure remote directory exists
  const dirExists = await sftp.exists(remoteDirectory);
  if (!dirExists) {
    await sftp.mkdir(remoteDirectory, true);
  }

  // Fast streaming upload
  await sftp.fastPut(localFilePath, remoteFilePath);

  // Verify remote size
  const remoteStat = await sftp.stat(remoteFilePath);
  const verified = remoteStat.size === localStat.size;

  if (!verified) {
    throw new Error(
      `SFTP Integrity Failure for ${fileName}: Local size (${localStat.size} bytes) does not match remote size (${remoteStat.size} bytes).`,
    );
  }

  return {
    localFile: localFilePath,
    remoteFile: remoteFilePath,
    localSize: localStat.size,
    remoteSize: remoteStat.size,
    verified: true,
  };
}

/**
 * Executes full Hostinger SFTP upload flow for database backup artifacts.
 */
export async function uploadBackupToHostingerSftp(
  localFiles: string[],
  configInput?: HostingerSftpConfig | null,
): Promise<{ success: boolean; results: UploadResult[]; error?: string }> {
  const config = configInput !== undefined ? configInput : parseHostingerSftpConfig();

  if (!config) {
    console.log("ℹ️ Hostinger SFTP backup upload skipped (HOSTINGER_SFTP_HOST / HOSTINGER_SFTP_USER not configured).");
    return { success: true, results: [] };
  }

  console.log("\n=======================================================");
  console.log("  🚀 HOSTINGER SFTP BACKUP TRANSPORT & INTEGRITY CHECK");
  console.log("=======================================================");
  console.log(`Host:        ${config.host}:${config.port}`);
  console.log(`User:        ${config.username}`);
  console.log(`Remote Path: ${config.remotePath}`);

  const sftp = new SftpClient();
  const results: UploadResult[] = [];

  try {
    const connectOptions: SftpClient.ConnectOptions = {
      host: config.host,
      port: config.port,
      username: config.username,
      readyTimeout: 20000,
    };

    if (config.privateKey) {
      connectOptions.privateKey = config.privateKey;
    } else if (config.password) {
      connectOptions.password = config.password;
    }

    console.log("Connecting to Hostinger SFTP server...");
    await sftp.connect(connectOptions);
    console.log("✅ SFTP Connection established.");

    for (const filePath of localFiles) {
      if (!fs.existsSync(filePath)) {
        console.warn(`⚠️ Skipping missing file: ${filePath}`);
        continue;
      }

      console.log(`Uploading ${path.basename(filePath)}...`);
      const res = await uploadAndVerifySftpFile(sftp, filePath, config.remotePath || "/backups");
      results.push(res);
      console.log(`  ✅ Uploaded & Verified: ${path.basename(filePath)} (${(res.remoteSize / 1024).toFixed(2)} KB)`);
    }

    await sftp.end();
    console.log("🎉 ALL HOSTINGER SFTP UPLOADS VERIFIED SUCCESSFULLY!");
    return { success: true, results };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error("❌ Hostinger SFTP upload failed:", errorMsg);
    try {
      await sftp.end();
    } catch {
      // Ignore disconnect error
    }
    return { success: false, results, error: errorMsg };
  }
}
