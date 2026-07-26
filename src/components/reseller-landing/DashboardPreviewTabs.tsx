"use client";

import { useState } from "react";
import Container from "@/components/ui/Container";
import {
  ShoppingBag,
  Wallet,
  Coins,
  BarChart3,
  Share2,
  ArrowUpRight,
} from "lucide-react";

const tabs = [
  {
    id: "orders",
    label: "Orders",
    icon: ShoppingBag,
    title: "Real-Time Order Tracking",
    description: "Monitor order status from placement, courier pickup, transit to final Cash on Delivery.",
    metrics: [
      { label: "Total Orders", val: "142" },
      { label: "In Transit", val: "18" },
      { label: "Delivered", val: "119" },
    ],
  },
  {
    id: "wallet",
    label: "Wallet",
    icon: Wallet,
    title: "Reseller Digital Wallet",
    description: "View available earnings, pending balance, lifetime profit, and transaction ledger.",
    metrics: [
      { label: "Available Balance", val: "৳14,250" },
      { label: "Pending Settlement", val: "৳3,800" },
      { label: "Lifetime Earned", val: "৳86,400" },
    ],
  },
  {
    id: "commission",
    label: "Commission",
    icon: Coins,
    title: "Itemized Commission Ledger",
    description: "Transparent breakdown of selling price, product cost, and profit margin per order.",
    metrics: [
      { label: "Avg Commission", val: "৳380 / item" },
      { label: "Profit Margin", val: "28.5%" },
      { label: "Bonus Rewards", val: "৳1,500" },
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    icon: BarChart3,
    title: "Sales & Audience Insights",
    description: "Identify top-selling products, high-margin categories, and customer growth trends.",
    metrics: [
      { label: "Monthly Growth", val: "+42%" },
      { label: "Top Category", val: "Electronics" },
      { label: "Conversion Rate", val: "8.4%" },
    ],
  },
  {
    id: "referral",
    label: "Referral",
    icon: Share2,
    title: "Referral & Attribution",
    description: "Share your unique referral code or link to earn 5% lifetime override on team sales.",
    metrics: [
      { label: "Referral Code", val: "NUSRAT10" },
      { label: "Active Team", val: "12 Resellers" },
      { label: "Team Earnings", val: "৳6,200" },
    ],
  },
  {
    id: "withdraw",
    label: "Withdraw",
    icon: ArrowUpRight,
    title: "Instant Withdrawal Workflow",
    description: "Request funds directly to your bKash, Nagad, Rocket, or Bank account with zero delay.",
    metrics: [
      { label: "Supported Channels", val: "bKash / Nagad / Bank" },
      { label: "Min Withdrawal", val: "৳500" },
      { label: "Payout Speed", val: "< 24 Hours" },
    ],
  },
];

export default function DashboardPreviewTabs() {
  const [activeTab, setActiveTab] = useState("wallet");
  const current = tabs.find((t) => t.id === activeTab) ?? tabs[1];

  return (
    <section className="py-16 sm:py-20 bg-white" aria-labelledby="dashboard-preview-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Powerful Reseller Portal
          </span>
          <h2
            id="dashboard-preview-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Reseller Dashboard Preview
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Take full control of your business with our intuitive, mobile-friendly reseller portal.
          </p>
        </div>

        {/* Tab Selection */}
        <div className="mt-10 flex flex-wrap justify-center gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  isActive
                    ? "bg-primary-600 text-white shadow-md"
                    : "bg-gray-100 text-ink-600 hover:bg-gray-200"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Preview Card Showcase */}
        <div className="mt-10 rounded-3xl border border-gray-200 bg-gradient-to-br from-ink-950 via-ink-900 to-primary-950 p-6 sm:p-10 text-white shadow-xl">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="flex flex-col gap-4 lg:col-span-5">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary-500/20 px-3 py-1 text-xs font-bold text-primary-300">
                <current.icon className="size-4" aria-hidden="true" />
                {current.label} Module
              </span>
              <h3 className="text-2xl font-extrabold text-white sm:text-3xl">{current.title}</h3>
              <p className="text-sm leading-relaxed text-ink-300">{current.description}</p>
            </div>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-3 gap-4 rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur">
                {current.metrics.map((m) => (
                  <div key={m.label} className="flex flex-col gap-1">
                    <span className="text-xs text-ink-400 font-medium">{m.label}</span>
                    <span className="text-lg font-extrabold text-white sm:text-xl">{m.val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
