-- CreateIndex
-- Prevents ever double-inserting the same ledger event (e.g. a "hold" or
-- "reseller_profit" entry) twice for one order. orderId is nullable, and
-- Postgres treats each NULL as distinct in a unique index, so this never
-- affects transaction types that don't carry an orderId (deposit,
-- withdrawal, adjustment).
CREATE UNIQUE INDEX "WalletTransaction_orderId_type_key" ON "WalletTransaction"("orderId", "type");
