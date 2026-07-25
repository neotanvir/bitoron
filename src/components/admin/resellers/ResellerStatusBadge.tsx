import Badge, { type BadgeTone } from "@/components/admin/Badge";
import type { ResellerStatus } from "@/lib/admin/store";

interface ResellerStatusBadgeProps {
  status: ResellerStatus;
}

/** Badge tone per reseller status — reuses the shared Badge primitive. */
const TONE: Record<ResellerStatus, BadgeTone> = {
  PENDING: "amber",
  ACTIVE: "green",
  SUSPENDED: "red",
};

const LABEL: Record<ResellerStatus, string> = {
  PENDING: "Pending",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};

/** Displays a reseller's status as a colored badge (Pending/Active/Suspended). */
export default function ResellerStatusBadge({ status }: ResellerStatusBadgeProps) {
  const tone = (status && TONE[status]) ? TONE[status] : "gray";
  const label = (status && LABEL[status]) ? LABEL[status] : (status ? String(status) : "Unknown");
  return <Badge tone={tone}>{label}</Badge>;
}
