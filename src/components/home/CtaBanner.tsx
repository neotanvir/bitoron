import { Bike } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";

export default function CtaBanner() {
  return (
    <section className="py-14 sm:py-16">
      <Container>
        <div className="relative overflow-hidden rounded-3xl bg-primary-600 px-6 py-10 sm:px-10 sm:py-14">
          <div className="relative z-10 max-w-xl">
            <h2 className="text-2xl font-extrabold text-white sm:text-3xl">
              Ready to Start Your Journey?
            </h2>
            <p className="mt-2 text-primary-50">
              Join thousands of successful resellers and start earning today!
            </p>
            <div className="mt-6 flex flex-wrap gap-4">
              <Button
                href="/become-a-reseller"
                variant="dark"
                size="lg"
                className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Join Now &ndash; It&rsquo;s Free
              </Button>
              <Button
                href="/#how-it-works"
                variant="outline-white"
                size="lg"
                className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Learn More
              </Button>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-8 -right-8 hidden size-48 items-center justify-center rounded-full bg-white/10 text-white sm:flex"
          >
            <Bike className="size-20" strokeWidth={1.5} />
          </div>
        </div>
      </Container>
    </section>
  );
}
