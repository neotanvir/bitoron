import Container from "@/components/ui/Container";
import { Share2, MessageCircle, Image as ImageIcon, Video, Smartphone, FileText, Download } from "lucide-react";

const resourceCards = [
  {
    title: "Facebook Posts",
    category: "Social Media Banners",
    description: "High-converting product ad banners tailored for Facebook Groups & Marketplace.",
    icon: Share2,
    color: "bg-blue-50 text-blue-600 border-blue-100",
  },
  {
    title: "Instagram Posts",
    category: "Feed Templates",
    description: "Square 1:1 lifestyle photos & carousel templates designed for Instagram shop pages.",
    icon: MessageCircle,
    color: "bg-pink-50 text-pink-600 border-pink-100",
  },
  {
    title: "HD Product Photos",
    category: "Gallery Images",
    description: "Studio-quality photos showcasing every product angle without supplier watermarks.",
    icon: ImageIcon,
    color: "bg-purple-50 text-purple-600 border-purple-100",
  },
  {
    title: "Promotional Videos",
    category: "Reels & TikTok",
    description: "Short 15-second product demonstration reels optimized for high engagement.",
    icon: Video,
    color: "bg-amber-50 text-amber-600 border-amber-100",
  },
  {
    title: "Story Templates",
    category: "WhatsApp & Instagram",
    description: "9:16 vertical story graphics highlighting flash sales and customer discounts.",
    icon: Smartphone,
    color: "bg-emerald-50 text-emerald-600 border-emerald-100",
  },
  {
    title: "Bangla Captions",
    category: "Copywriting Assets",
    description: "Pre-written Bangla marketing text with features, pricing, and order calls-to-action.",
    icon: FileText,
    color: "bg-indigo-50 text-indigo-600 border-indigo-100",
  },
];

export default function MarketingResources() {
  return (
    <section className="py-16 sm:py-20 bg-gray-50/60" aria-labelledby="marketing-resources-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Ready-To-Use Marketing Kit
          </span>
          <h2
            id="marketing-resources-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Marketing Resources
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            We provide all promotional materials so you can start attracting customers instantly.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {resourceCards.map((item) => (
            <div
              key={item.title}
              className="group relative flex flex-col justify-between rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary-300 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className={`flex size-12 items-center justify-center rounded-xl border ${item.color}`}>
                    <item.icon className="size-6" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-400">
                    {item.category}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-ink-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{item.description}</p>
              </div>

              <div className="mt-6 flex items-center gap-1.5 text-xs font-bold text-primary-600 transition-colors group-hover:text-primary-700">
                <Download className="size-4" aria-hidden="true" />
                <span>1-Click Download Bundle</span>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
