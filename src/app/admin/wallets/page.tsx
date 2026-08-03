import WalletsManager from "@/components/admin/wallets/WalletsManager";
import {
  getAdminWalletsAction,
  getAdminWalletTransactionsAction,
} from "@/app/actions/admin/financeActions";

export const dynamic = "force-dynamic";

export default async function AdminWalletsPage() {
  const [walletsRes, txRes] = await Promise.all([
    getAdminWalletsAction(),
    getAdminWalletTransactionsAction(),
  ]);

  return (
    <WalletsManager
      initialWallets={walletsRes.wallets}
      initialTransactions={txRes.transactions}
    />
  );
}
