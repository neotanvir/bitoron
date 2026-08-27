import assert from "node:assert";
import fs from "fs";
import path from "path";
import os from "os";
import SftpClient from "ssh2-sftp-client";
import {
  parseHostingerSftpConfig,
  compressFileGzip,
  uploadAndVerifySftpFile,
} from "./hostinger-sftp";

export async function runHostingerSftpTests() {
  console.log("\n=== HOSTINGER SFTP BACKUP INTEGRATION TESTS ===");

  // 1. Config Parsing Test
  {
    const configDisabled = parseHostingerSftpConfig({
      HOSTINGER_SFTP_HOST: "",
      HOSTINGER_SFTP_USER: "",
    });
    assert.strictEqual(configDisabled, null, "Disabled config returns null");

    const configCustom = parseHostingerSftpConfig({
      HOSTINGER_SFTP_HOST: "sftp.bitoron.bd",
      HOSTINGER_SFTP_PORT: "65002",
      HOSTINGER_SFTP_USER: "bitoron_backup",
      HOSTINGER_SFTP_PASS: "SecretPass123!",
      HOSTINGER_SFTP_PATH: "/home/bitoron/backups",
    });

    assert.ok(configCustom !== null, "Valid env vars parse into config");
    assert.strictEqual(configCustom?.host, "sftp.bitoron.bd");
    assert.strictEqual(configCustom?.port, 65002);
    assert.strictEqual(configCustom?.username, "bitoron_backup");
    assert.strictEqual(configCustom?.password, "SecretPass123!");
    assert.strictEqual(configCustom?.remotePath, "/home/bitoron/backups");
    console.log("  ✅ PASS: 1. Hostinger SFTP configuration parsing from env vars");
  }

  // 2. Gzip Compression Test
  {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-test-gzip-"));
    const dummyPath = path.join(tmpDir, "dummy_dump.sql");
    const dummyContent = "CREATE TABLE dummy (id INT PRIMARY KEY);\n" + "INSERT INTO dummy VALUES (1);\n".repeat(500);
    fs.writeFileSync(dummyPath, dummyContent);

    const gzPath = await compressFileGzip(dummyPath);
    assert.ok(fs.existsSync(gzPath), "Gzip file exists");
    const rawSize = fs.statSync(dummyPath).size;
    const gzSize = fs.statSync(gzPath).size;
    assert.ok(gzSize < rawSize, "Compressed file size is smaller than raw file size");

    fs.rmSync(tmpDir, { recursive: true, force: true });
    console.log("  ✅ PASS: 2. Gzip SQL dump compression");
  }

  // 3. SFTP Upload Integrity Verification Mock Test
  {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-test-sftp-"));
    const dummyFile = path.join(tmpDir, "test_file.json");
    fs.writeFileSync(dummyFile, JSON.stringify({ test: "data" }));

    const dummyStat = fs.statSync(dummyFile);

    // Mock SftpClient for unit test verification without real network call
    const mockSftp = {
      exists: async () => true,
      mkdir: async () => true,
      fastPut: async () => true,
      stat: async () => ({ size: dummyStat.size }),
    } as unknown as SftpClient;

    const uploadRes = await uploadAndVerifySftpFile(mockSftp, dummyFile, "/remote/backups");
    assert.strictEqual(uploadRes.verified, true, "Remote size match confirms upload integrity");
    assert.strictEqual(uploadRes.localSize, uploadRes.remoteSize);

    fs.rmSync(tmpDir, { recursive: true, force: true });
    console.log("  ✅ PASS: 3. SFTP upload size integrity verification");
  }

  console.log("✅ ALL HOSTINGER SFTP INTEGRATION TESTS PASSED!");
}

if (require.main === module) {
  runHostingerSftpTests().catch((e) => {
    console.error("❌ Hostinger SFTP test failed:", e);
    process.exit(1);
  });
}
