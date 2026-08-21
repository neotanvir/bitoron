import type { Metadata } from "next";
import { Clock, Globe, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";
import { getSiteFooterContactInfo } from "@/lib/homepage/cmsSettings";

export const metadata: Metadata = {
  title: "Contact Us | Bitoron.bd",
  description:
    "Get in touch with the Bitoron.bd team. Reach us by phone, email, or social media for reseller support and general enquiries.",
};

export default async function ContactPage() {
  const contact = await getSiteFooterContactInfo();

  const channels = [
    {
      icon: Phone,
      title: "Phone",
      lines: [contact.phone],
      href: `tel:${contact.phone.replace(/[^0-9+]/g, "")}`,
      linkLabel: "Call now",
    },
    {
      icon: Mail,
      title: "Email",
      lines: ["support@bitoron.bd"],
      href: "mailto:support@bitoron.bd",
      linkLabel: "Send email",
    },
    ...(contact.whatsapp
      ? [
          {
            icon: MessageCircle,
            title: "WhatsApp",
            lines: [contact.whatsapp],
            href: `https://wa.me/${contact.whatsapp.replace(/[^0-9]/g, "")}`,
            linkLabel: "Chat on WhatsApp",
          },
        ]
      : []),
    {
      icon: Globe,
      title: "Facebook",
      lines: ["facebook.com/bitoron.bd"],
      href: "https://facebook.com/bitoron.bd",
      linkLabel: "Message us",
    },
  ];

  return (
    <div className="pb-16">
      <PageHeader
        title="Contact Us"
        description="We're here to help resellers and customers. Reach out through any of the channels below."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Contact Us" }]}
      />

      <Container className="mt-10 flex flex-col gap-10">
        <ul className="grid gap-4 sm:grid-cols-2">
          {channels.map((channel) => (
            <li
              key={channel.title}
              className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <channel.icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-ink-900">{channel.title}</p>
                {channel.lines.map((line) => (
                  <p key={line} className="text-sm text-ink-500">
                    {line}
                  </p>
                ))}
                <a
                  href={channel.href}
                  target={channel.href.startsWith("http") ? "_blank" : undefined}
                  rel={channel.href.startsWith("http") ? "noopener noreferrer" : undefined}
                  className="mt-1 inline-block text-sm font-semibold text-primary-600 hover:text-primary-700"
                >
                  {channel.linkLabel}
                </a>
              </div>
            </li>
          ))}
        </ul>

        <div className="grid gap-4 rounded-2xl bg-gray-50 p-6 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 size-5 shrink-0 text-primary-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink-900">Office</p>
              <p className="text-sm text-ink-500">{contact.address}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 size-5 shrink-0 text-primary-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink-900">Support hours</p>
              <p className="text-sm text-ink-500">Saturday – Thursday, 10:00 AM – 8:00 PM</p>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
