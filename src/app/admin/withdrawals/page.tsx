import WithdrawalsManager from "@/components/admin/withdrawals/WithdrawalsManager";
import { getAdminWithdrawalsAction } from "@/app/actions/admin/financeActions";

export const dynamic = "force-dynamic";

export default async function AdminWithdrawalsPage() {
  const result = await getAdminWithdrawalsAction();

  return <WithdrawalsManager initialWithdrawals={result.withdrawals} />;
}
