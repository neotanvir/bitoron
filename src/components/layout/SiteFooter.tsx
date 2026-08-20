import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import Container from "@/components/ui/Container";
import Logo from "@/components/layout/Logo";

interface FooterLink {
  label: string;
  href: string;
}

const shopLinks: FooterLink[] = [
  { label: "All Products", href: "/products" },
  { label: "Categories", href: "/categories" },
  { label: "Become a Reseller", href: "/become-a-reseller" },
  { label: "Pricing", href: "/pricing" },
  { label: "Wishlist", href: "/wishlist" },
];

const companyLinks: FooterLink[] = [
  { label: "About Us", href: "/about" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Blog", href: "/blog" },
  { label: "Contact Us", href: "/contact" },
];

const legalLinks: FooterLink[] = [
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Privacy Policy", href: "/privacy" },
];

const socialLinks = [
  { label: "Facebook", href: "https://facebook.com/bitoron.bd" },
  { label: "Instagram", href: "https://instagram.com/bitoron.bd" },
  { label: "YouTube", href: "https://youtube.com/@bitoron" },
];

function LinkColumn({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div>
      <h3 className="text-sm font-bold text-ink-900">{title}</h3>
      <ul className="mt-3 flex flex-col gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="text-sm text-ink-500 transition-colors hover:text-primary-600"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { DEFAULT_SITE_FOOTER_CONTACT_INFO, type SiteFooterContactInfo, type SiteIdentityInfo } from "@/lib/homepage/cmsSettings";

export default function SiteFooter({
  contactInfo,
  identity,
}: {
  contactInfo?: SiteFooterContactInfo;
  identity?: SiteIdentityInfo;
}) {
  const year = new Date().getFullYear();
  const contact = contactInfo || DEFAULT_SITE_FOOTER_CONTACT_INFO;

  return (
    <footer className="mt-16 border-t border-gray-100 bg-white">
      <Container className="py-12">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 lg:grid-cols-5">
          <div className="col-span-2 lg:col-span-2">
            <Logo name={identity?.storeName} tagline={identity?.tagline} logoUrl={identity?.logoUrl} />
            <p className="mt-4 max-w-sm text-sm text-ink-500">
              Bitoron.bd is a zero-investment reselling platform for Bangladesh. Browse the
              catalog, share products with your audience, and earn profit on every order — we
              handle sourcing, packing, and delivery.
            </p>
            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                Follow us
              </p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-ink-500 transition-colors hover:text-primary-600"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <LinkColumn title="Shop" links={shopLinks} />
          <LinkColumn title="Company" links={companyLinks} />

          <div>
            <h3 className="text-sm font-bold text-ink-900">Contact</h3>
            <ul className="mt-3 flex flex-col gap-3 text-sm text-ink-500">
              {contact.address && (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden="true" />
                  {contact.address}
                </li>
              )}
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden="true" />
                <a href={`tel:${contact.phone.replace(/\s+/g, "")}`} className="transition-colors hover:text-primary-600">
                  {contact.phone}
                </a>
              </li>
              {contact.whatsapp && (
                <li className="flex items-start gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden="true" />
                  <a
                    href={`https://wa.me/${contact.whatsapp.replace(/[^0-9]/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-primary-600"
                  >
                    WhatsApp: {contact.whatsapp}
                  </a>
                </li>
              )}
              <li className="flex items-start gap-2">
                <Mail className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden="true" />
                <a
                  href={`mailto:${contact.email}`}
                  className="transition-colors hover:text-primary-600"
                >
                  {contact.email}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-gray-100 pt-6 sm:flex-row">
          <p className="text-xs text-ink-400">
            © {year} Bitoron.bd. All rights reserved.
            <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-500">v0.3.0</span>
          </p>
          <ul className="flex items-center gap-4">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-xs font-medium text-ink-500 transition-colors hover:text-primary-600"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </footer>
  );
}
