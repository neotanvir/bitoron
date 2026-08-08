"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";

/**
 * All reports read only immutable snapshot fields already stored on Order/
 * OrderItem at order-creation time (subtotal, platformCost, resellerProfit,
 * securityDeposit, discountTotal, deliveryCost) — never the live Product
 * catalog. A product's price/cost can change after an order is placed; the
 * order's own snapshot is what actually happened financially, and is what
 * these reports must agree with.
 */

export interface ReportRangeInput {
  /** ISO date strings — parsed to Date server-side rather than accepting a Date across the action boundary. */
  start: string;
  end: string;
}

export type OrderSourceFilter = "ALL" | "CUSTOMER" | "RESELLER";

function parseRange(input: ReportRangeInput): { start: Date; end: Date } {
  return { start: new Date(input.start), end: new Date(input.end) };
}

function sourceWhere(source?: OrderSourceFilter): Record<string, unknown> {
  if (source === "CUSTOMER") return { resellerId: null };
  if (source === "RESELLER") return { resellerId: { not: null } };
  return {};
}

// ---------------------------------------------------------------------------
// Sales Report
// ---------------------------------------------------------------------------

export interface SalesReportData {
  totalSales: number;
  totalOrders: number;
  customerOrders: number;
  resellerOrders: number;
}

export async function getSalesReportAction(
  input: ReportRangeInput & { source?: OrderSourceFilter },
): Promise<{ success: boolean; data?: SalesReportData; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { start, end } = parseRange(input);
    const where = {
      createdAt: { gte: start, lte: end },
      status: { not: "CANCELLED" as const },
      ...sourceWhere(input.source),
    };

    const [totals, customerOrders, resellerOrders] = await Promise.all([
      prisma.order.aggregate({ where, _sum: { subtotal: true }, _count: { _all: true } }),
      prisma.order.count({ where: { ...where, resellerId: null } }),
      prisma.order.count({ where: { ...where, resellerId: { not: null } } }),
    ]);

    return {
      success: true,
      data: {
        totalSales: Number(totals._sum.subtotal || 0),
        totalOrders: totals._count._all,
        customerOrders,
        resellerOrders,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load sales report.";
    return { success: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// Daily Report
// ---------------------------------------------------------------------------

export interface DailyReportRow {
  date: string; // YYYY-MM-DD
  revenue: number;
  productCost: number;
  grossProfit: number;
  deliveryCost: number;
  discounts: number;
  netProfit: number;
  orders: number;
}

export async function getDailyReportAction(
  input: ReportRangeInput & { source?: OrderSourceFilter },
): Promise<{ success: boolean; data?: DailyReportRow[]; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { start, end } = parseRange(input);

    const orders = await prisma.order.findMany({
      where: {
        createdAt: { gte: start, lte: end },
        status: { not: "CANCELLED" },
        ...sourceWhere(input.source),
      },
      select: {
        createdAt: true,
        subtotal: true,
        platformCost: true,
        deliveryCost: true,
        discountTotal: true,
      },
    });

    const byDay = new Map<string, DailyReportRow>();
    for (const o of orders) {
      const day = o.createdAt.toISOString().slice(0, 10);
      const row =
        byDay.get(day) ??
        ({ date: day, revenue: 0, productCost: 0, grossProfit: 0, deliveryCost: 0, discounts: 0, netProfit: 0, orders: 0 } as DailyReportRow);

      row.revenue += Number(o.subtotal);
      row.productCost += Number(o.platformCost);
      row.deliveryCost += Number(o.deliveryCost);
      row.discounts += Number(o.discountTotal);
      row.orders += 1;
      byDay.set(day, row);
    }

    const rows = [...byDay.values()]
      .map((row) => ({
        ...row,
        grossProfit: row.revenue - row.productCost,
        netProfit: row.revenue - row.productCost - row.deliveryCost - row.discounts,
      }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));

    return { success: true, data: rows };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load daily report.";
    return { success: false, error: message };
  }
}

// ---------------------------------------------------------------------------
// Business Report
// ---------------------------------------------------------------------------

export interface BusinessReportData {
  totalRevenue: number;
  directCustomerSales: number;
  resellerAttributedSales: number;
  resellerPurchaseValue: number;
  resellerProfit: number;
  platformProfit: number;
  subscriptionIncome: number;
  depositsCollected: number;
  withdrawalsPaid: number;
}

export async function getBusinessReportAction(
  input: ReportRangeInput,
): Promise<{ success: boolean; data?: BusinessReportData; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const { start, end } = parseRange(input);
    const baseWhere = { createdAt: { gte: start, lte: end }, status: { not: "CANCELLED" as const } };

    const [allOrders, directOrders, resellerOrders, subscriptions, withdrawals] = await Promise.all([
      prisma.order.aggregate({
        where: baseWhere,
        _sum: { subtotal: true, platformCost: true, securityDeposit: true },
      }),
      prisma.order.aggregate({
        where: { ...baseWhere, resellerId: null },
        _sum: { subtotal: true },
      }),
      prisma.order.aggregate({
        where: { ...baseWhere, resellerId: { not: null } },
        _sum: { subtotal: true, resellerProfit: true },
      }),
      prisma.reseller.aggregate({
        where: { subscriptionPaymentStatus: "PAID", subscriptionPaymentDate: { gte: start, lte: end } },
        _sum: { subscriptionFee: true },
      }),
      prisma.withdrawalRequest.aggregate({
        where: { status: "Paid", processedAt: { gte: start, lte: end } },
        _sum: { amount: true },
      }),
    ]);

    const totalRevenue = Number(allOrders._sum.subtotal || 0);
    const totalPlatformCost = Number(allOrders._sum.platformCost || 0);
    const resellerAttributedSales = Number(resellerOrders._sum.subtotal || 0);
    // Order.resellerProfit is populated for *every* order, not just
    // reseller-attributed ones — for a direct order it holds the platform's
    // own full margin (unitPrice - platformCost via a different cost basis),
    // not a reseller's cut, since there's no reseller involved. Scoping to
    // resellerId-not-null orders is what makes this genuinely "what
    // resellers earned," matching the reseller dashboard's own figures.
    const resellerAttributedProfit = Number(resellerOrders._sum.resellerProfit || 0);

    return {
      success: true,
      data: {
        totalRevenue,
        directCustomerSales: Number(directOrders._sum.subtotal || 0),
        resellerAttributedSales,
        // Reseller purchase value = what the reseller paid Bitoron for these
        // items = attributed sales minus the markup the reseller kept.
        resellerPurchaseValue: resellerAttributedSales - resellerAttributedProfit,
        resellerProfit: resellerAttributedProfit,
        // Total margin (revenue - platform's true cost) minus only the slice
        // of that margin actually paid out to resellers.
        platformProfit: totalRevenue - totalPlatformCost - resellerAttributedProfit,
        subscriptionIncome: Number(subscriptions._sum.subscriptionFee || 0),
        depositsCollected: Number(allOrders._sum.securityDeposit || 0),
        withdrawalsPaid: Number(withdrawals._sum.amount || 0),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load business report.";
    return { success: false, error: message };
  }
}
