"use client";

import { useCallback, useMemo, useRef, useState, useTransition, useEffect } from "react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import { TextareaField } from "@/components/admin/form";
import Modal from "@/components/admin/Modal";
import DataTable from "@/components/admin/DataTable";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate, humanizeOrderStatus } from "@/lib/admin";
import { useAuth } from "@/components/auth/AuthProvider";
import { DollarSign, ImagePlus, Wallet, AlertCircle, Plus, ShoppingBag, Clock, TrendingUp, Settings, X } from "lucide-react";
import type { ResellerDashboardData } from "@/app/actions/reseller/profileActions";
import {
  getResellerProductsAction,
  createResellerOrderAction,
  requestResellerWithdrawalAction,
  cancelWithdrawalRequestAction,
  submitOrderDepositProofAction,
} from "@/app/actions/reseller/orderActions";
import { uploadDepositProofImageAction } from "@/app/actions/reseller/depositProofActions";
import ResellerOrderDetailModal from "@/components/reseller/ResellerOrderDetailModal";
import BangladeshLocationSelect from "@/components/checkout/BangladeshLocationSelect";
import { useRouter } from "next/navigation";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import ThemeToggle from "@/components/theme/ThemeToggle";

interface CatalogProduct {
  id: string;
  name: string;
  slug: string;
  cost: number;
  minSellingPrice: number;
  price: number;
  stockQuantity: number;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    price: number | null;
    cost: number | null;
    stockQuantity: number;
  }>;
}

export default function ResellerDashboardClient({
  initialData,
}: {
  initialData: ResellerDashboardData | null;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Withdrawal state
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState(1000);
  const [paymentMethod, setPaymentMethod] = useState<"BKASH" | "NAGAD" | "ROCKET" | "UPAY" | "BANK_TRANSFER">("BKASH");
  const [mfsMobileNumber, setMfsMobileNumber] = useState("");
  const [mfsAccountType, setMfsAccountType] = useState<"PERSONAL" | "AGENT">("PERSONAL");
  const [bankName, setBankName] = useState("");
  const [bankAccountHolder, setBankAccountHolder] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankBranchName, setBankBranchName] = useState("");
  const [bankRoutingNumber, setBankRoutingNumber] = useState("");
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // New Order state
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Selected customer order detail modal state — tracks which order is open.
  const [threadOrderId, setThreadOrderId] = useState<string | null>(null);

  // Deposit proof submission state — depositProofUrl holds the uploaded
  // image's URL (set by uploadDepositProofImageAction, not pasted by hand).
  const [depositProofOrderId, setDepositProofOrderId] = useState<string | null>(null);
  const [depositProofUrl, setDepositProofUrl] = useState("");
  const [depositProofFileName, setDepositProofFileName] = useState("");
  const [depositProofUploading, setDepositProofUploading] = useState(false);
  const [depositProofNote, setDepositProofNote] = useState("");
  const [depositProofError, setDepositProofError] = useState<string | null>(null);
  const depositProofFileInputRef = useRef<HTMLInputElement>(null);

  // Stable identity across re-renders (e.g. every keystroke while a modal's
  // form is open) — passed as `onClose` to `Modal`, whose own focus-handling
  // effect keys off `open` only and reads `onClose` via a ref, but keeping
  // these stable too avoids relying on that alone.
  const closeOrderModal = useCallback(() => setOrderModalOpen(false), []);
  const closeDepositProofModal = useCallback(() => {
    setDepositProofOrderId(null);
    setDepositProofUrl("");
    setDepositProofFileName("");
    setDepositProofNote("");
    setDepositProofError(null);
  }, []);
  const closeThreadModal = useCallback(() => setThreadOrderId(null), []);
  const closeWithdrawModal = useCallback(() => setWithdrawModalOpen(false), []);

  const hasReseller = initialData?.hasResellerProfile && initialData?.reseller;
  const reseller = initialData?.reseller;
  const wallet = initialData?.wallet;
  const orders = initialData?.orders ?? [];
  const withdrawals = initialData?.withdrawals ?? [];
  const depositStatus = initialData?.depositStatus ?? "PENDING";

  // Reseller.status is the single authoritative field for what this account
  // may actually do — selling/withdrawal actions are also rejected
  // server-side (createResellerOrderAction, requestResellerWithdrawalAction,
  // updateResellerProfileAction) if status isn't ACTIVE, so this only
  // controls what the UI offers, never the only line of defense.
  const isActive = reseller?.status === "ACTIVE";
  const NON_ACTIVE_NOTICES: Partial<Record<string, { title: string; description: string }>> = {
    PENDING: {
      title: "Application Pending Review",
      description:
        "Your reseller application is awaiting admin approval. You can browse your dashboard, but placing customer orders and requesting payouts are disabled until you're approved.",
    },
    SUSPENDED: {
      title: "Account Suspended",
      description:
        "Your reseller account has been suspended. Placing customer orders and requesting payouts are disabled. Contact support if you believe this is a mistake.",
    },
    REJECTED: {
      title: "Application Rejected",
      description:
        "Your reseller application was not approved, so selling features are unavailable. Contact support for more information.",
    },
  };
  const statusNotice = reseller && !isActive ? NON_ACTIVE_NOTICES[reseller.status] : null;

  const resellerCode = useMemo(() => {
    return reseller?.referralCode || reseller?.referralNumber || reseller?.storeSlug || "UNASSIGNED";
  }, [reseller]);

  // Selected product logic for pricing calculation
  const selectedProduct = useMemo(
    () => catalogProducts.find((p) => p.id === selectedProductId),
    [catalogProducts, selectedProductId],
  );

  const selectedVariant = useMemo(() => {
    if (!selectedProduct) return null;
    return selectedProduct.variants.find((v) => v.id === selectedVariantId) ?? selectedProduct.variants[0];
  }, [selectedProduct, selectedVariantId]);

  const unitCost = useMemo(() => {
    if (!selectedProduct) return 0;
    return selectedVariant?.cost ?? selectedProduct.cost;
  }, [selectedProduct, selectedVariant]);

  const minSellingPrice = useMemo(() => {
    if (!selectedProduct) return 0;
    return selectedProduct.minSellingPrice;
  }, [selectedProduct]);

  const calculatedProfit = useMemo(() => {
    if (!selectedProduct || sellingPrice <= 0) return 0;
    return (sellingPrice - unitCost) * quantity;
  }, [selectedProduct, sellingPrice, unitCost, quantity]);

  // Load catalog on order modal open
  useEffect(() => {
    if (orderModalOpen && catalogProducts.length === 0) {
      getResellerProductsAction().then((res) => {
        if (res.success && res.products.length > 0) {
          setCatalogProducts(res.products);
          setSelectedProductId(res.products[0].id);
          setSellingPrice(res.products[0].price);
          if (res.products[0].variants.length > 0) {
            setSelectedVariantId(res.products[0].variants[0].id);
          }
        }
      });
    }
  }, [orderModalOpen, catalogProducts.length]);

  // Pre-fill withdrawal payment details from reseller saved profile data as defaults
  useEffect(() => {
    if (withdrawModalOpen && reseller) {
      if (paymentMethod === "BKASH" && !mfsMobileNumber && reseller.bkashNumber) {
        setMfsMobileNumber(reseller.bkashNumber);
      } else if (paymentMethod === "NAGAD" && !mfsMobileNumber && reseller.nagadNumber) {
        setMfsMobileNumber(reseller.nagadNumber);
      } else if (paymentMethod === "BANK_TRANSFER" && !bankAccountNumber && reseller.bankAccountDetails) {
        setBankAccountNumber(reseller.bankAccountDetails);
      }
    }
  }, [withdrawModalOpen, paymentMethod, reseller, mfsMobileNumber, bankAccountNumber]);

  function handleProductSelect(productId: string) {
    setSelectedProductId(productId);
    const prod = catalogProducts.find((p) => p.id === productId);
    if (prod) {
      setSellingPrice(prod.price);
      if (prod.variants.length > 0) {
        setSelectedVariantId(prod.variants[0].id);
      } else {
        setSelectedVariantId("");
      }
    }
  }

  function openThread(orderId: string) {
    setThreadOrderId(orderId);
  }

  async function handleDepositProofUpload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setDepositProofError("Only image files are allowed.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setDepositProofError("Image is too large (max 8MB).");
      return;
    }
    setDepositProofError(null);
    setDepositProofUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadDepositProofImageAction(formData);
      if (!res.success) {
        setDepositProofError(res.error || "Failed to upload image.");
        return;
      }
      setDepositProofUrl(res.url);
      setDepositProofFileName(res.name);
    } finally {
      setDepositProofUploading(false);
      if (depositProofFileInputRef.current) {
        depositProofFileInputRef.current.value = "";
      }
    }
  }

  function handleRemoveDepositProofImage() {
    setDepositProofUrl("");
    setDepositProofFileName("");
  }

  function handleSubmitDepositProof() {
    if (!depositProofOrderId) return;
    const hasImage = Boolean(depositProofUrl.trim());
    const hasDetails = Boolean(depositProofNote.trim());
    if (!hasImage && !hasDetails) {
      setDepositProofError("Provide a payment proof image (recommended) or your transaction details.");
      return;
    }
    setDepositProofError(null);
    startTransition(async () => {
      const res = await submitOrderDepositProofAction({
        orderId: depositProofOrderId,
        proofUrl: depositProofUrl.trim() || undefined,
        note: depositProofNote.trim() || undefined,
      });
      if (!res.success) {
        setDepositProofError(res.error || "Failed to submit deposit proof.");
        return;
      }
      setDepositProofOrderId(null);
      setDepositProofUrl("");
      setDepositProofFileName("");
      setDepositProofNote("");
      router.refresh();
    });
  }

  function handleRequestWithdrawal() {
    if (withdrawAmount <= 0 || withdrawAmount > (wallet?.availableBalance || 0)) {
      setWithdrawError(`Please enter a valid amount up to available balance (${formatTaka(wallet?.availableBalance || 0)}).`);
      return;
    }

    let accountNumberStr = "";
    let paymentDetailsPayload: Record<string, unknown> | undefined;

    if (paymentMethod === "BANK_TRANSFER") {
      if (!bankName.trim() || !bankAccountHolder.trim() || !bankAccountNumber.trim() || !bankBranchName.trim()) {
        setWithdrawError("Bank Name, Account Holder Name, Account Number, and Branch Name are required.");
        return;
      }
      accountNumberStr = `${bankAccountNumber.trim()} (${bankName.trim()})`;
      paymentDetailsPayload = {
        type: "BANK_TRANSFER",
        bankName: bankName.trim(),
        accountHolderName: bankAccountHolder.trim(),
        accountNumber: bankAccountNumber.trim(),
        branchName: bankBranchName.trim(),
        routingNumber: bankRoutingNumber.trim() || undefined,
      };
    } else {
      // MFS: BKASH, NAGAD, ROCKET, UPAY
      if (!mfsMobileNumber.trim()) {
        setWithdrawError("Mobile wallet phone number is required.");
        return;
      }
      accountNumberStr = `${mfsMobileNumber.trim()} (${mfsAccountType})`;
      paymentDetailsPayload = {
        type: "MFS",
        provider: paymentMethod,
        mobileNumber: mfsMobileNumber.trim(),
        accountType: mfsAccountType,
      };
    }

    setWithdrawError(null);
    startTransition(async () => {
      const res = await requestResellerWithdrawalAction({
        amount: withdrawAmount,
        paymentMethod,
        accountNumber: accountNumberStr,
        paymentDetails: paymentDetailsPayload,
      });

      if (!res.success) {
        setWithdrawError(res.error || "Failed to submit withdrawal request.");
        return;
      }

      setWithdrawModalOpen(false);
      router.refresh();
    });
  }

  function handleCancelWithdrawal(withdrawalId: string) {
    startTransition(async () => {
      await cancelWithdrawalRequestAction({ withdrawalId });
      router.refresh();
    });
  }

  function handleCreateOrderSubmit() {
    if (!customerName.trim() || !customerPhone.trim()) {
      setOrderError("Customer name and phone number are required.");
      return;
    }

    if (!addressLine.trim() || !district.trim() || !city.trim()) {
      setOrderError("Complete delivery address, district, and city/upazila are required.");
      return;
    }

    if (!selectedProduct) {
      setOrderError("Please select a product.");
      return;
    }

    if (sellingPrice < minSellingPrice) {
      setOrderError(`Selling price (৳${sellingPrice}) cannot be less than minimum selling price (৳${minSellingPrice}).`);
      return;
    }

    setOrderError(null);
    startTransition(async () => {
      const res = await createResellerOrderAction({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: {
          line1: addressLine.trim(),
          district: district.trim(),
          city: city.trim(),
        },
        items: [
          {
            productId: selectedProduct.id,
            variantId: selectedVariant?.id || null,
            productName: selectedProduct.name,
            sku: selectedVariant?.sku || selectedProduct.slug.toUpperCase(),
            unitCost,
            minSellingPrice,
            sellingPrice,
            quantity,
          },
        ],
      });

      if (!res.success) {
        setOrderError(res.error || "Failed to create customer order.");
        return;
      }

      setOrderModalOpen(false);
      setCustomerName("");
      setCustomerPhone("");
      setAddressLine("");
      setDistrict("");
      setCity("");
      router.refresh();
    });
  }

  // Unlinked Reseller State
  if (!hasReseller || !reseller) {
    return (
      <div className="py-16 sm:py-24">
        <Container className="max-w-2xl text-center">
          <div className="rounded-3xl border border-gray-200 bg-white p-8 shadow-sm sm:p-12">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertCircle className="size-8" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
              Reseller Account Not Activated
            </h1>
            <p className="mt-3 text-sm text-ink-600">
              Your logged-in account (<span className="font-semibold text-ink-900">{user?.email || user?.name || "Current User"}</span>) does not have an active reseller profile registered in our system.
            </p>
            <p className="mt-1 text-xs text-ink-400">
              Zero mock reseller data is shown to protect account security and privacy.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button href="/become-a-reseller" size="lg">
                Apply to Become a Reseller
              </Button>
              <Button href="/contact" variant="secondary" size="lg">
                Contact Support
              </Button>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <ThemeProvider>
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-primary-600 to-violet-600 p-6 text-white shadow-xl sm:flex-row sm:items-center sm:p-8">
          <div>
            <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">
              Reseller Partner Portal
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {reseller.fullName || reseller.storeName || "Reseller Partner"}
            </h1>
            <p className="mt-1 text-xs text-primary-100 sm:text-sm">
              Reseller Code: <span className="font-mono font-bold text-white">{resellerCode}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ThemeToggle className="bg-white/20 text-white hover:bg-white/30 hover:text-white" />
            <Button
              onClick={() => setOrderModalOpen(true)}
              variant="dark"
              size="lg"
              disabled={!isActive}
            >
              <Plus className="size-4" aria-hidden="true" />
              New Customer Order
            </Button>
            <Button onClick={() => setWithdrawModalOpen(true)} variant="secondary" size="lg" disabled={!isActive}>
              <Wallet className="size-4 text-primary-600" aria-hidden="true" />
              Request Payout
            </Button>
            <Button href="/reseller/settings" variant="secondary" size="lg">
              <Settings className="size-4 text-primary-600" aria-hidden="true" />
              Settings
            </Button>
          </div>
        </div>

        {/* Account status notice — shown whenever the reseller isn't ACTIVE.
            Selling/withdrawal actions are also rejected server-side, so this
            is purely explanatory, not the enforcement itself. */}
        {statusNotice && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-ink-900">{statusNotice.title}</h2>
              <p className="mt-1 text-sm text-ink-600">{statusNotice.description}</p>
            </div>
          </div>
        )}

        {/* Metrics Overview — Powered strictly by WalletProjectionService.
            "Available Balance" is the only figure that's actually
            withdrawable right now — Pending Profit is real money you've
            earned but is still inside its clearance window, deliberately
            kept visually and semantically separate so it's never mistaken
            for spendable balance. Anchored as the account menu's Wallet target. */}
        <div id="wallet" className="grid gap-4 scroll-mt-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Available Balance</span>
              <DollarSign className="size-4 text-success-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-success-600">
              {formatTaka(wallet?.availableBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Ready for instant payout</p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Pending Profit</span>
              <Clock className="size-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-amber-600">
              {formatTaka(wallet?.pendingProfit || 0)}
            </p>
            <p className="mt-1 text-xs text-amber-700/80">
              Earned on delivered orders — not yet withdrawable, released after admin review
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Lifetime Earnings</span>
              <TrendingUp className="size-4 text-primary-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(wallet?.lifetimeEarnings || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Total profit ever earned, pending + released</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Pending Settlement</span>
              <Wallet className="size-4 text-accent-500" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-accent-500">
              {formatTaka(wallet?.heldBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Released upon order delivery</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Balance</span>
              <DollarSign className="size-4 text-primary-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(wallet?.totalBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Total ledger balance</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Withdrawn</span>
              <Wallet className="size-4 text-ink-500" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(wallet?.totalWithdrawn || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Paid out to your accounts</p>
          </div>
        </div>

        {/* Panel Reseller Order Workflow Banner */}
        <div className="rounded-2xl border border-primary-100 bg-primary-50/50 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-ink-900">
                <ShoppingBag className="size-4 text-primary-600" aria-hidden="true" />
                Panel-Based Order & Dropshipping Workflow
              </h2>
              <p className="text-xs text-ink-600">
                Acquire customers independently. Place customer orders directly from your panel using the <span className="font-semibold text-ink-900">“New Customer Order”</span> button above. Orders automatically attribute profit to your wallet upon courier delivery.
              </p>
            </div>
          </div>
        </div>

        {/* Tables: Real Attributed Orders & Withdrawal History (Full-width stacked rows) */}
        {/* Reseller Orders — full-width row, anchored as the account menu's My Orders target */}
        <div id="orders" className="flex flex-col gap-4 scroll-mt-4">
          <h2 className="text-lg font-bold text-ink-900">My Customer Orders</h2>
          <DataTable
            columns={[
              { header: "Order", cell: (o) => <span className="font-mono text-xs text-ink-900">{o.orderNumber}</span> },
              { header: "Customer", cell: (o) => o.customerName },
              { header: "Product", cell: (o) => <span className="text-xs text-ink-700">{o.productSummary}</span> },
              { header: "Amount", align: "right", cell: (o) => formatTaka(o.grandTotal) },
              { header: "Status", cell: (o) => <Badge tone={statusTone(o.status)}>{humanizeOrderStatus(o.status)}</Badge> },
              {
                header: "Account Funding",
                cell: () =>
                  depositStatus === "VERIFIED" ? (
                    <Badge tone="green">Verified</Badge>
                  ) : (
                    <Badge tone="amber">Pending</Badge>
                  ),
              },
              { header: "Profit", align: "right", cell: (o) => <span className="font-bold text-success-600">{formatTaka(o.resellerProfit)}</span> },
              { header: "Date", align: "right", cell: (o) => formatDate(new Date(o.createdAt)) },
              {
                header: "Deposit Proof",
                cell: (o) => {
                  if (o.depositProofStatus === "NOT_REQUIRED") return <span className="text-xs text-ink-400">—</span>;
                  if (o.depositProofStatus === "PENDING_SUBMISSION" || o.depositProofStatus === "REJECTED") {
                    return (
                      <div className="flex flex-col gap-1">
                        <Badge tone={o.depositProofStatus === "REJECTED" ? "red" : "amber"}>
                          {o.depositProofStatus === "REJECTED" ? "Rejected" : "Deposit Required"}
                        </Badge>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setDepositProofOrderId(o.id);
                            setDepositProofUrl("");
                            setDepositProofNote("");
                            setDepositProofError(null);
                          }}
                        >
                          Submit proof
                        </Button>
                      </div>
                    );
                  }
                  return (
                    <Badge tone={o.depositProofStatus === "VERIFIED" ? "green" : "amber"}>
                      {o.depositProofStatus === "VERIFIED" ? "Verified" : "Waiting for Verification"}
                    </Badge>
                  );
                },
              },
              {
                header: "Thread",
                cell: (o) => (
                  <Button variant="secondary" onClick={() => openThread(o.id)}>
                    View
                  </Button>
                ),
              },
            ]}
            rows={orders}
            getRowId={(o) => o.id}
            onRowClick={(o) => openThread(o.id)}
            emptyTitle="No orders placed yet"
            emptyDescription="Use the 'New Customer Order' button to place your first customer order."
          />
        </div>

        {/* Withdrawal History — separate full-width row below My Customer Orders */}
        <div id="withdrawals" className="flex flex-col gap-4 scroll-mt-4">
          <h2 className="text-lg font-bold text-ink-900">Withdrawal History</h2>
          <DataTable
            columns={[
              { header: "Amount", cell: (w) => <span className="font-bold text-ink-900">{formatTaka(w.amount)}</span> },
              { header: "Method", cell: (w) => `${w.paymentMethod} (${w.accountNumber})` },
              { header: "Status", cell: (w) => <Badge tone={statusTone(w.status)}>{humanizeStatus(w.status)}</Badge> },
              { header: "Requested", align: "right", cell: (w) => formatDate(new Date(w.createdAt)) },
              {
                header: "Processed",
                align: "right",
                hideOnMobile: true,
                cell: (w) => (w.processedAt ? formatDate(new Date(w.processedAt)) : "—"),
              },
              {
                header: "",
                align: "right",
                cell: (w) =>
                  w.status === "Pending" ? (
                    <button
                      type="button"
                      className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                      disabled={isPending}
                      onClick={() => handleCancelWithdrawal(w.id)}
                    >
                      Cancel
                    </button>
                  ) : null,
              },
            ]}
            rows={withdrawals}
            getRowId={(w) => w.id}
            emptyTitle="No withdrawal requests yet"
            emptyDescription="Use the 'Request Payout' button to request a payout from your available balance."
          />
        </div>

        {/* New Customer Order Modal */}
        {orderModalOpen && (
          <Modal
            open
            onClose={closeOrderModal}
            title="Place Customer Order"
            description="Enter customer details and select product to place an order from your reseller panel."
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={closeOrderModal}>
                  Cancel
                </Button>
                <Button onClick={handleCreateOrderSubmit} disabled={isPending}>
                  {isPending ? "Creating Order…" : "Place Order"}
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              {orderError && (
                <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                  {orderError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Customer Full Name"
                  value={customerName}
                  onChange={setCustomerName}
                  placeholder="e.g. Abul Hasan"
                  required
                />
                <TextField
                  label="Customer Phone Number"
                  value={customerPhone}
                  onChange={setCustomerPhone}
                  placeholder="e.g. 017XXXXXXXX"
                  required
                />
              </div>

              <TextField
                label="Delivery Address"
                value={addressLine}
                onChange={setAddressLine}
                placeholder="House 12, Road 4, Sector 7"
                required
              />

              <BangladeshLocationSelect
                districtValue={district}
                cityValue={city}
                districtError={orderError && !district ? "District is required" : undefined}
                cityError={orderError && !city ? "City / Upazila is required" : undefined}
                onDistrictChange={setDistrict}
                onCityChange={setCity}
              />

              {/* Product Selection */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="reseller-product" className="text-xs font-semibold text-ink-800">
                  Select Catalog Product
                </label>
                <select
                  id="reseller-product"
                  value={selectedProductId}
                  onChange={(e) => handleProductSelect(e.target.value)}
                  className="h-11 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                >
                  {catalogProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — (Cost: ৳{p.cost} | Min Price: ৳{p.minSellingPrice})
                    </option>
                  ))}
                </select>
              </div>

              {/* Variant & Quantity */}
              <div className="grid gap-4 sm:grid-cols-2">
                {selectedProduct && selectedProduct.variants.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="reseller-variant" className="text-xs font-semibold text-ink-800">
                      Product Variant
                    </label>
                    <select
                      id="reseller-variant"
                      value={selectedVariantId}
                      onChange={(e) => setSelectedVariantId(e.target.value)}
                      className="h-11 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                    >
                      {selectedProduct.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.sku}) — Stock: {v.stockQuantity}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <TextField
                  label="Quantity"
                  type="number"
                  value={quantity.toString()}
                  onChange={(val) => setQuantity(Math.max(1, Number(val)))}
                  required
                />
              </div>

              {/* Pricing & Margin Calculator */}
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <TextField
                  label={`Your Selling Price to Customer (Min: ৳${minSellingPrice})`}
                  type="number"
                  value={sellingPrice.toString()}
                  onChange={(val) => setSellingPrice(Number(val))}
                  required
                />
                <div className="mt-3 flex items-center justify-between border-t border-gray-200 pt-2 text-xs">
                  <span className="font-semibold text-ink-700">Estimated Reseller Profit:</span>
                  <span className={`font-bold ${calculatedProfit > 0 ? "text-success-600" : "text-ink-500"}`}>
                    {formatTaka(calculatedProfit)}
                  </span>
                </div>
              </div>
            </div>
          </Modal>
        )}

        {/* Deposit Proof Submission Modal */}
        {depositProofOrderId && (
          <Modal
            open
            onClose={closeDepositProofModal}
            title="Submit Security Deposit Proof"
            description="Upload a payment screenshot (recommended) and/or enter your transaction details. A Bitoron admin will verify it before this order can proceed."
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={closeDepositProofModal}>
                  Cancel
                </Button>
                <Button onClick={handleSubmitDepositProof} disabled={isPending || depositProofUploading}>
                  {isPending ? "Submitting…" : "Submit Proof"}
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              {depositProofError && (
                <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">{depositProofError}</div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
                <span className="text-xs font-semibold text-ink-500">Required Security Deposit</span>
                <span className="text-sm font-extrabold text-ink-900">
                  {formatTaka(initialData?.requiredSecurityDeposit ?? 0)}
                </span>
              </div>

              {/* Payment Proof Image (Recommended) — uploaded directly, never a pasted URL */}
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-ink-800">Payment Proof Image (Recommended)</span>
                <input
                  ref={depositProofFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleDepositProofUpload(e.target.files?.[0])}
                />
                {depositProofUrl ? (
                  <div className="flex items-start gap-3 rounded-xl border border-gray-200 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={depositProofUrl}
                      alt="Payment proof preview"
                      className="size-20 shrink-0 rounded-lg border border-gray-100 object-cover"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <span className="truncate text-xs font-medium text-ink-700">{depositProofFileName || "Uploaded image"}</span>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-xs"
                          onClick={() => depositProofFileInputRef.current?.click()}
                          disabled={depositProofUploading}
                        >
                          <ImagePlus className="size-3.5" aria-hidden="true" />
                          Replace
                        </Button>
                        <Button variant="secondary" className="h-8 px-3 text-xs" onClick={handleRemoveDepositProofImage} disabled={depositProofUploading}>
                          <X className="size-3.5" aria-hidden="true" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => depositProofFileInputRef.current?.click()}
                    disabled={depositProofUploading}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center transition-colors hover:border-primary-400 hover:bg-primary-50/40 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <ImagePlus className="size-6 text-ink-400" aria-hidden="true" />
                    <span className="text-xs font-semibold text-ink-700">
                      {depositProofUploading ? "Uploading…" : "Upload screenshot"}
                    </span>
                    <span className="text-[11px] text-ink-400">PNG/JPG up to 8MB</span>
                  </button>
                )}
              </div>

              <TextareaField
                label="Transaction Details"
                value={depositProofNote}
                onChange={(value) => setDepositProofNote(value)}
                rows={4}
                placeholder={"e.g.\nbKash payment\nAmount: ৳200\nTrxID: ABC123XYZ\nSender: 017XXXXXXXX\nDate: 16 Aug 2026"}
              />
            </div>
          </Modal>
        )}

        {/* Reseller Customer Order Detail Modal */}
        {threadOrderId && (
          <ResellerOrderDetailModal
            orderId={threadOrderId}
            onClose={closeThreadModal}
          />
        )}

        {/* Withdrawal Modal */}
        {withdrawModalOpen && (
          <Modal
            open
            onClose={closeWithdrawModal}
            title="Request Payout / Withdrawal"
            description={`Available for payout: ${formatTaka(wallet?.availableBalance || 0)}`}
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={closeWithdrawModal}>
                  Cancel
                </Button>
                <Button onClick={handleRequestWithdrawal} disabled={isPending}>
                  {isPending ? "Submitting…" : "Submit Request"}
                </Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              {withdrawError && (
                <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                  {withdrawError}
                </div>
              )}
              <TextField
                label="Amount (BDT)"
                type="number"
                value={withdrawAmount.toString()}
                onChange={(val) => setWithdrawAmount(Number(val))}
                required
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="payout-method" className="text-xs font-semibold text-ink-800">
                  Payment Method
                </label>
                <select
                  id="payout-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as "BKASH" | "NAGAD" | "ROCKET" | "UPAY" | "BANK_TRANSFER")}
                  className="h-11 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                >
                  <option value="BKASH">bKash (Mobile Wallet)</option>
                  <option value="NAGAD">Nagad (Mobile Wallet)</option>
                  <option value="ROCKET">Rocket (Mobile Wallet)</option>
                  <option value="UPAY">Upay (Mobile Wallet)</option>
                  <option value="BANK_TRANSFER">Bank Transfer (EFT / NPSB)</option>
                </select>
              </div>

              {paymentMethod === "BANK_TRANSFER" ? (
                <div className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                  <span className="text-xs font-semibold text-ink-800">Bank Transfer Details</span>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField
                      label="Bank Name"
                      value={bankName}
                      onChange={setBankName}
                      placeholder="e.g. Dutch-Bangla Bank, BRAC Bank, City Bank"
                      required
                    />
                    <TextField
                      label="Account Holder Name"
                      value={bankAccountHolder}
                      onChange={setBankAccountHolder}
                      placeholder="e.g. Abul Hasan"
                      required
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField
                      label="Account Number"
                      value={bankAccountNumber}
                      onChange={setBankAccountNumber}
                      placeholder="e.g. 151.110.XXXXXX"
                      required
                    />
                    <TextField
                      label="Branch Name"
                      value={bankBranchName}
                      onChange={setBankBranchName}
                      placeholder="e.g. Uttara Branch, Dhaka"
                      required
                    />
                  </div>
                  <TextField
                    label="Routing Number (Optional)"
                    value={bankRoutingNumber}
                    onChange={setBankRoutingNumber}
                    placeholder="e.g. 09026XXXX"
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                  <span className="text-xs font-semibold text-ink-800">{paymentMethod} Wallet Details</span>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField
                      label="Mobile Number"
                      value={mfsMobileNumber}
                      onChange={setMfsMobileNumber}
                      placeholder="e.g. 017XXXXXXXX"
                      required
                    />
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="mfs-account-type" className="text-xs font-semibold text-ink-800">
                        Account Type
                      </label>
                      <select
                        id="mfs-account-type"
                        value={mfsAccountType}
                        onChange={(e) => setMfsAccountType(e.target.value as "PERSONAL" | "AGENT")}
                        className="h-11 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                      >
                        <option value="PERSONAL">Personal</option>
                        <option value="AGENT">Agent</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Modal>
        )}
      </Container>
    </div>
    </ThemeProvider>
  );
}
