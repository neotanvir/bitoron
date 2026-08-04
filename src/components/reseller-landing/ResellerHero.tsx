"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Container from "@/components/ui/Container";
import ResellerVideoModal from "./ResellerVideoModal";
import { Check, Play, ShieldCheck, Sparkles, TrendingUp, Users } from "lucide-react";

export default function ResellerHero() {
  const [videoOpen, setVideoOpen] = useState(false);

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-primary-50/60 via-white to-white py-16 sm:py-20 lg:py-24">
      {/* Decorative background glows */}
      <div
        className="pointer-events-none absolute left-1/2 top-0 -z-10 -translate-x-1/2 blur-3xl"
        aria-hidden="true"
      >
        <div className="h-64 w-[40rem] rounded-full bg-primary-200/40 opacity-70" />
      </div>

      <Container>
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          {/* Left Column: Headlines & Actions */}
          <div className="flex flex-col gap-6 text-center lg:col-span-7 lg:text-left">
            <div className="inline-flex items-center gap-2 self-center rounded-full border border-primary-200 bg-primary-50 px-3.5 py-1.5 text-xs font-bold text-primary-700 sm:text-sm lg:self-start">
              <Sparkles className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
              <span>Bangladesh&apos;s #1 Zero-Investment Reseller Platform</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl lg:text-5xl lg:leading-[1.15]">
              Start Your Online Business Without Inventory
            </h1>

            <p className="text-base leading-relaxed text-ink-600 sm:text-lg">
              Sell thousands of products with Bitoron while we handle inventory, packaging,
              delivery, and customer support. You set the prices and keep 100% of your earnings.
            </p>

            <div className="mt-2 flex flex-col gap-3.5 sm:flex-row sm:justify-center lg:justify-start">
              <Button href="/register?role=reseller" size="lg" className="w-full sm:w-auto shadow-lg shadow-primary-500/20 hover:shadow-xl hover:shadow-primary-500/30 transition-all">
                Become a Reseller
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setVideoOpen(true)}
                className="w-full gap-2.5 sm:w-auto"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-primary-100 text-primary-600">
                  <Play className="size-3.5 fill-current ml-0.5" aria-hidden="true" />
                </span>
                Watch How It Works
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium text-ink-500 lg:justify-start">
              <span className="inline-flex items-center gap-1">
                <Check className="size-3.5 text-success-600" aria-hidden="true" />
                No Investment Required
              </span>
              <span className="inline-flex items-center gap-1">
                <Check className="size-3.5 text-success-600" aria-hidden="true" />
                100% Free Account
              </span>
              <span className="inline-flex items-center gap-1">
                <Check className="size-3.5 text-success-600" aria-hidden="true" />
                Fast bKash/Nagad Payouts
              </span>
            </div>

            {/* Quick Proof Badges */}
            <div className="mt-6 grid grid-cols-3 gap-4 border-t border-gray-100 pt-6">
              <div className="flex flex-col items-center lg:items-start">
                <span className="flex items-center gap-1.5 text-lg font-bold text-ink-900 sm:text-xl">
                  <Users className="size-4 text-primary-600" aria-hidden="true" />
                  10,000+
                </span>
                <span className="text-xs text-ink-500">Active Resellers</span>
              </div>
              <div className="flex flex-col items-center lg:items-start">
                <span className="flex items-center gap-1.5 text-lg font-bold text-ink-900 sm:text-xl">
                  <TrendingUp className="size-4 text-primary-600" aria-hidden="true" />
                  500,000+
                </span>
                <span className="text-xs text-ink-500">Orders Delivered</span>
              </div>
              <div className="flex flex-col items-center lg:items-start">
                <span className="flex items-center gap-1.5 text-lg font-bold text-ink-900 sm:text-xl">
                  <ShieldCheck className="size-4 text-primary-600" aria-hidden="true" />
                  5,000+
                </span>
                <span className="text-xs text-ink-500">Catalog Products</span>
              </div>
            </div>
          </div>

          {/* Right Column: Promotional Video Thumbnail Card */}
          <div className="lg:col-span-5">
            <div
              onClick={() => setVideoOpen(true)}
              className="group relative cursor-pointer overflow-hidden rounded-3xl border border-gray-200/80 bg-white p-3 shadow-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-ink-950">
                {/* Thumbnail Background Visual */}
                <div className="absolute inset-0 bg-gradient-to-br from-primary-900/90 via-ink-950 to-primary-950 flex flex-col justify-between p-6">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                      2 Min Video Overview
                    </span>
                    <span className="flex size-2 rounded-full bg-primary-400 animate-ping" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-medium uppercase tracking-wider text-primary-300">
                      Bitoron Academy
                    </p>
                    <p className="text-lg font-bold text-white sm:text-xl">
                      How to Earn ৳30,000/mo Without Capital
                    </p>
                  </div>
                </div>

                {/* Animated Play Button */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="flex size-16 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:bg-primary-500 sm:size-20">
                    <Play className="size-8 fill-current ml-1 sm:size-10" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>

      <ResellerVideoModal open={videoOpen} onClose={() => setVideoOpen(false)} />
    </section>
  );
}
