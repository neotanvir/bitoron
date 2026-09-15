/**
 * Compatibility entry point. The Hostinger SFTP offsite implementation lives
 * in src/lib/backup/offsite.ts (single canonical configuration, remote size +
 * SHA-256 verification, results recorded on BackupRecord).
 */
export {
  createSftpRemoteFs,
  mirrorRestoreLogOffsite,
  resolveOffsiteConfig,
  uploadBackupOffsite,
  type OffsiteConfig,
  type OffsiteConfigResolution,
  type OffsiteConfigState,
  type OffsiteFile,
  type OffsiteUploadResult,
  type RemoteFs,
} from "../src/lib/backup/offsite";
