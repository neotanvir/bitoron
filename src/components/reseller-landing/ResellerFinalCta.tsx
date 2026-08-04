import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";

export default function ResellerFinalCta() {
  return (
    <section className="py-16 sm:py-20 bg-white">
      <Container>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-500 to-primary-700 p-8 sm:p-12 lg:p-16 text-center text-white shadow-2xl">
          {/* Decorative blurred background shapes */}
          <div
            className="pointer-events-none absolute -left-20 -top-20 size-80 rounded-full bg-white/10 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-20 -bottom-20 size-80 rounded-full bg-black/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center gap-6">
            <span className="rounded-full bg-white/20 px-4 py-1 text-xs font-bold uppercase tracking-wider text-white backdrop-blur">
              Start Earning Today
            </span>

            <h2 className="text-3xl font-extrabold text-white sm:text-4xl lg:text-5xl">
              Ready to Start Your Business?
            </h2>

            <p className="text-base text-primary-50 sm:text-lg leading-relaxed">
              Join 15,000+ entrepreneurs earning monthly income with zero inventory and zero upfront investment.
            </p>

            <div className="mt-2">
              <Button href="/register?role=reseller" variant="dark" size="lg">
                Become a Reseller Today
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
