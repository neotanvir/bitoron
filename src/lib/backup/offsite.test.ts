import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveOffsiteConfig, uploadBackupOffsite, type OffsiteConfig, type RemoteFs } from "./offsite";
import { generateBackupId } from "./paths";

/** In-memory SFTP stand-in with switchable faults. */
class FakeRemote implements RemoteFs {
  files = new Map<string, Buffer>();
  dirs = new Set<string>();
  connected = false;
  faults: { connect?: boolean; corruptPut?: boolean; truncatePut?: boolean; putFailuresLeft?: number } = {};
  async connect() {
    if (this.faults.connect) throw new Error("connect ECONNREFUSED sftp.example.com:65002 (password=hunter2hunter2)");
    this.connected = true;
  }
  async mkdirp(dir: string) {
    this.dirs.add(dir);
  }
  async exists(p: string) {
    return this.files.has(p);
  }
  async put(local: string, remote: string) {
    if ((this.faults.putFailuresLeft ?? 0) > 0) {
      this.faults.putFailuresLeft!--;
      throw new Error("transient write failure");
    }
    let data = fs.readFileSync(local);
    if (this.faults.corruptPut) data = Buffer.concat([data.subarray(0, data.length - 1), Buffer.from([data[data.length - 1] ^ 0xff])]);
    if (this.faults.truncatePut) data = data.subarray(0, data.length - 1);
    this.files.set(remote, data);
  }
  async size(p: string) {
    const f = this.files.get(p);
    if (!f) throw new Error("no such file");
    return f.length;
  }
  async sha256(p: string) {
    const f = this.files.get(p);
    if (!f) throw new Error("no such file");
    return crypto.createHash("sha256").update(f).digest("hex");
  }
  async rename(from: string, to: string) {
    const f = this.files.get(from);
    if (!f) throw new Error("no such file");
    this.files.delete(from);
    this.files.set(to, f);
  }
  async remove(p: string) {
    this.files.delete(p);
  }
  async end() {
    this.connected = false;
  }
}

export async function runOffsiteTests() {
  console.log("=== OFFSITE (HOSTINGER SFTP) TESTS ===");

  // 1. One canonical configuration; ENABLED respected; legacy names reported; incomplete is not "configured"
  {
    assert.strictEqual(resolveOffsiteConfig({}).state, "NOT_CONFIGURED");
    const full = { HOSTINGER_SFTP_HOST: "sftp.example.com", HOSTINGER_SFTP_USER: "u1", HOSTINGER_SFTP_PASSWORD: "pw" };
    const ok = resolveOffsiteConfig(full);
    assert.strictEqual(ok.state, "CONFIGURED");
    assert.strictEqual(ok.config?.port, 65002);
    assert.strictEqual(ok.config?.basePath, "/backups");
    assert.strictEqual(resolveOffsiteConfig({ ...full, HOSTINGER_SFTP_ENABLED: "false" }).state, "DISABLED");
    assert.strictEqual(resolveOffsiteConfig({ HOSTINGER_SFTP_HOST: "sftp.example.com" }).state, "INCOMPLETE", "host alone is NOT configured");
    assert.strictEqual(resolveOffsiteConfig({ HOSTINGER_SFTP_HOST: "h", HOSTINGER_SFTP_USER: "u" }).state, "INCOMPLETE", "no password/key is NOT configured");
    const legacy = resolveOffsiteConfig({ HOSTINGER_SFTP_HOST: "h", HOSTINGER_SFTP_USERNAME: "u", HOSTINGER_SFTP_PASS: "p" });
    assert.strictEqual(legacy.state, "CONFIGURED");
    assert.strictEqual(legacy.issues.length, 2, "legacy USERNAME/PASS names are reported");
    assert.strictEqual(resolveOffsiteConfig({ ...full, HOSTINGER_SFTP_PATH: "/backups/../../etc" }).state, "INCOMPLETE", "remote path traversal refused");
    assert.strictEqual(resolveOffsiteConfig({ ...full, HOSTINGER_SFTP_PATH: "relative/dir" }).state, "INCOMPLETE");
    assert.ok(!JSON.stringify(ok.issues).includes("pw"));
    console.log("  ✅ PASS: 1. single canonical config; ENABLED, incomplete, legacy and traversal handled");
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-offsite-"));
  const artifact = path.join(dir, "bitoron_app_x.sql.gz");
  fs.writeFileSync(artifact, crypto.randomBytes(4096));
  const file = { localPath: artifact, sizeBytes: fs.statSync(artifact).size, sha256: crypto.createHash("sha256").update(fs.readFileSync(artifact)).digest("hex") };
  const config: OffsiteConfig = { host: "sftp.example.com", port: 65002, username: "u1", password: "hunter2hunter2", basePath: "/backups" };
  const backupId = generateBackupId();

  try {
    // 2. Verified upload lands under <base>/<backupId>/ with the final name only after checks
    {
      const remote = new FakeRemote();
      const res = await uploadBackupOffsite({ remote, config, backupId, files: [file] });
      assert.strictEqual(res.status, "UPLOADED_VERIFIED");
      assert.ok(remote.files.has(`/backups/${backupId}/bitoron_app_x.sql.gz`));
      assert.ok(![...remote.files.keys()].some((k) => k.endsWith(".partial")));
      assert.strictEqual(remote.connected, false, "connection closed");
      console.log("  ✅ PASS: 2. verified upload (size + remote SHA-256) and atomic rename");
    }

    // 3. Checksum mismatch is visible as FAILED (never a silent success)
    {
      const remote = new FakeRemote();
      remote.faults.corruptPut = true;
      const res = await uploadBackupOffsite({ remote, config, backupId, files: [file], attemptsPerFile: 2 });
      assert.strictEqual(res.status, "FAILED");
      assert.match(res.error ?? "", /SHA-256 mismatch/);
      assert.ok(!remote.files.has(`/backups/${backupId}/bitoron_app_x.sql.gz`), "corrupt copy never gets the final name");
      console.log("  ✅ PASS: 3. remote SHA-256 mismatch is reported as FAILED");
    }

    // 4. Size mismatch and connection failures are FAILED, and errors never contain the password
    {
      const remote = new FakeRemote();
      remote.faults.truncatePut = true;
      const res = await uploadBackupOffsite({ remote, config, backupId, files: [file], attemptsPerFile: 1 });
      assert.strictEqual(res.status, "FAILED");
      assert.match(res.error ?? "", /size mismatch/i);

      const down = new FakeRemote();
      down.faults.connect = true;
      const res2 = await uploadBackupOffsite({ remote: down, config, backupId, files: [file] });
      assert.strictEqual(res2.status, "FAILED");
      assert.ok(!(res2.error ?? "").includes("hunter2hunter2"), "SFTP password must be scrubbed from errors");
      console.log("  ✅ PASS: 4. size mismatch / connection failure are FAILED with credential-free errors");
    }

    // 5. Transient failures are retried; an existing remote file with different content is never overwritten
    {
      const remote = new FakeRemote();
      remote.faults.putFailuresLeft = 1;
      const res = await uploadBackupOffsite({ remote, config, backupId, files: [file], attemptsPerFile: 3 });
      assert.strictEqual(res.status, "UPLOADED_VERIFIED", "one transient failure is retried");

      const clash = new FakeRemote();
      clash.files.set(`/backups/${backupId}/bitoron_app_x.sql.gz`, Buffer.from("different"));
      const res2 = await uploadBackupOffsite({ remote: clash, config, backupId, files: [file], attemptsPerFile: 1 });
      assert.strictEqual(res2.status, "FAILED");
      assert.strictEqual(clash.files.get(`/backups/${backupId}/bitoron_app_x.sql.gz`)?.toString(), "different", "existing remote file untouched");
      await assert.rejects(() => uploadBackupOffsite({ remote: new FakeRemote(), config, backupId: "../../etc", files: [file] }));
      console.log("  ✅ PASS: 5. retries transient errors; never overwrites differing remote files; invalid ids refused");
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log("  Offsite: all tests passed.\n");
}

if (require.main === module) {
  runOffsiteTests().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
