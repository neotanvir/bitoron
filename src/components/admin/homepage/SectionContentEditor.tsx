"use client";
import Link from "next/link";

import { TextField, TextareaField } from "@/components/admin/form";
import ListEditor from "@/components/admin/homepage/ListEditor";
import PickerEditor, { type PickerOption } from "@/components/admin/homepage/PickerEditor";
import { createId } from "@/lib/admin/store";
import type {
  BannerItem,
  CollectionItem,
  FaqItem,
  HomepageSectionContent,
  LinkRef,
  PromoBlockItem,
  TestimonialItem,
} from "@/lib/admin/store";

interface SectionContentEditorProps {
  content: HomepageSectionContent;
  onChange: (content: HomepageSectionContent) => void;
  productOptions: PickerOption[];
  categoryOptions: PickerOption[];
  brandOptions: PickerOption[];
}

function LinkFields({
  value,
  onChange,
  label = "Button",
}: {
  value: LinkRef;
  onChange: (link: LinkRef) => void;
  label?: string;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField
        label={`${label} label`}
        value={value.label}
        onChange={(text) => onChange({ ...value, label: text })}
      />
      <TextField
        label={`${label} link`}
        value={value.href}
        onChange={(href) => onChange({ ...value, href })}
        placeholder="/products"
      />
    </div>
  );
}

/**
 * Renders the right editor for a homepage section's content, discriminated by
 * `content.type`. Pure and controlled — it never touches the store; the parent
 * commits the returned content.
 */
export default function SectionContentEditor({
  content,
  onChange,
  productOptions,
  categoryOptions,
  brandOptions,
}: SectionContentEditorProps) {
  switch (content.type) {
    case "HERO": {
      const { hero } = content;
      return (
        <div className="flex flex-col gap-4">
          <TextField
            label="Headline"
            value={hero.headline}
            onChange={(headline) => onChange({ type: "HERO", hero: { ...hero, headline } })}
          />
          <TextareaField
            label="Subheadline"
            value={hero.subheadline}
            rows={3}
            onChange={(subheadline) => onChange({ type: "HERO", hero: { ...hero, subheadline } })}
          />
          <TextField
            label="Image URL"
            value={hero.imageUrl}
            onChange={(imageUrl) => onChange({ type: "HERO", hero: { ...hero, imageUrl } })}
          />
          <LinkFields
            label="Primary button"
            value={hero.primaryCta}
            onChange={(primaryCta) => onChange({ type: "HERO", hero: { ...hero, primaryCta } })}
          />
          <LinkFields
            label="Secondary button"
            value={hero.secondaryCta}
            onChange={(secondaryCta) => onChange({ type: "HERO", hero: { ...hero, secondaryCta } })}
          />
        </div>
      );
    }

    case "PROMO_BANNERS":
      return (
        <ListEditor<BannerItem>
          items={content.banners}
          onChange={(banners) => onChange({ type: "PROMO_BANNERS", banners })}
          createItem={() => ({
            id: createId("ban"),
            title: "",
            subtitle: "",
            imageUrl: "",
            cta: { label: "", href: "" },
          })}
          addLabel="Add banner"
          itemLabel={(_, index) => `Banner ${index + 1}`}
          renderItem={(item, update) => (
            <div className="flex flex-col gap-3">
              <TextField label="Title" value={item.title} onChange={(title) => update({ title })} />
              <TextField
                label="Subtitle"
                value={item.subtitle}
                onChange={(subtitle) => update({ subtitle })}
              />
              <TextField
                label="Image URL"
                value={item.imageUrl}
                onChange={(imageUrl) => update({ imageUrl })}
              />
              <LinkFields value={item.cta} onChange={(cta) => update({ cta })} />
            </div>
          )}
        />
      );

    case "FEATURED_COLLECTIONS":
      return (
        <ListEditor<CollectionItem>
          items={content.collections}
          onChange={(collections) => onChange({ type: "FEATURED_COLLECTIONS", collections })}
          createItem={() => ({
            id: createId("col"),
            title: "",
            description: "",
            imageUrl: "",
            cta: { label: "", href: "" },
          })}
          addLabel="Add collection"
          itemLabel={(_, index) => `Collection ${index + 1}`}
          renderItem={(item, update) => (
            <div className="flex flex-col gap-3">
              <TextField label="Title" value={item.title} onChange={(title) => update({ title })} />
              <TextareaField
                label="Description"
                value={item.description}
                rows={2}
                onChange={(description) => update({ description })}
              />
              <TextField
                label="Image URL"
                value={item.imageUrl}
                onChange={(imageUrl) => update({ imageUrl })}
              />
              <LinkFields value={item.cta} onChange={(cta) => update({ cta })} />
            </div>
          )}
        />
      );

    case "PROMOTIONAL_BLOCKS":
      return (
        <ListEditor<PromoBlockItem>
          items={content.blocks}
          onChange={(blocks) => onChange({ type: "PROMOTIONAL_BLOCKS", blocks })}
          createItem={() => ({
            id: createId("blk"),
            title: "",
            description: "",
            imageUrl: "",
            background: "#F0FDF4",
            cta: { label: "", href: "" },
          })}
          addLabel="Add block"
          itemLabel={(_, index) => `Block ${index + 1}`}
          renderItem={(item, update) => (
            <div className="flex flex-col gap-3">
              <TextField label="Title" value={item.title} onChange={(title) => update({ title })} />
              <TextareaField
                label="Description"
                value={item.description}
                rows={2}
                onChange={(description) => update({ description })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Image URL"
                  value={item.imageUrl}
                  onChange={(imageUrl) => update({ imageUrl })}
                />
                <TextField
                  label="Background color"
                  value={item.background}
                  onChange={(background) => update({ background })}
                  placeholder="#F0FDF4"
                />
              </div>
              <LinkFields value={item.cta} onChange={(cta) => update({ cta })} />
            </div>
          )}
        />
      );

    case "TESTIMONIALS":
      return (
        <ListEditor<TestimonialItem>
          items={content.testimonials}
          onChange={(testimonials) => onChange({ type: "TESTIMONIALS", testimonials })}
          createItem={() => ({
            id: createId("tst"),
            name: "",
            role: "",
            quote: "",
            rating: 5,
            initials: "",
          })}
          addLabel="Add testimonial"
          itemLabel={(item, index) => item.name || `Testimonial ${index + 1}`}
          renderItem={(item, update) => (
            <div className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Name" value={item.name} onChange={(name) => update({ name })} />
                <TextField label="Role" value={item.role} onChange={(role) => update({ role })} />
              </div>
              <TextareaField
                label="Quote"
                value={item.quote}
                rows={3}
                onChange={(quote) => update({ quote })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Rating (0–5)"
                  type="number"
                  min={0}
                  value={String(item.rating)}
                  onChange={(rating) => update({ rating: Number(rating) || 0 })}
                />
                <TextField
                  label="Initials"
                  value={item.initials}
                  onChange={(initials) => update({ initials })}
                />
              </div>
            </div>
          )}
        />
      );

    case "FAQ":
      return (
        <ListEditor<FaqItem>
          items={content.faqs}
          onChange={(faqs) => onChange({ type: "FAQ", faqs })}
          createItem={() => ({ id: createId("faq"), question: "", answer: "" })}
          addLabel="Add question"
          itemLabel={(item, index) => item.question || `Question ${index + 1}`}
          renderItem={(item, update) => (
            <div className="flex flex-col gap-3">
              <TextField
                label="Question"
                value={item.question}
                onChange={(question) => update({ question })}
              />
              <TextareaField
                label="Answer"
                value={item.answer}
                rows={3}
                onChange={(answer) => update({ answer })}
              />
            </div>
          )}
        />
      );

    case "NEWSLETTER": {
      const { newsletter } = content;
      return (
        <div className="flex flex-col gap-4">
          <TextField
            label="Heading"
            value={newsletter.heading}
            onChange={(heading) => onChange({ type: "NEWSLETTER", newsletter: { ...newsletter, heading } })}
          />
          <TextareaField
            label="Subheading"
            value={newsletter.subheading}
            rows={2}
            onChange={(subheading) =>
              onChange({ type: "NEWSLETTER", newsletter: { ...newsletter, subheading } })
            }
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Input placeholder"
              value={newsletter.placeholder}
              onChange={(placeholder) =>
                onChange({ type: "NEWSLETTER", newsletter: { ...newsletter, placeholder } })
              }
            />
            <TextField
              label="Button label"
              value={newsletter.buttonLabel}
              onChange={(buttonLabel) =>
                onChange({ type: "NEWSLETTER", newsletter: { ...newsletter, buttonLabel } })
              }
            />
          </div>
        </div>
      );
    }

    case "FLASH_SALE": {
      const { flashSale } = content;
      return (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Badge label"
              value={flashSale.badgeLabel}
              onChange={(badgeLabel) =>
                onChange({ type: "FLASH_SALE", flashSale: { ...flashSale, badgeLabel } })
              }
            />
            <TextField
              label="Ends at"
              type="date"
              value={flashSale.endsAt ?? ""}
              onChange={(endsAt) =>
                onChange({ type: "FLASH_SALE", flashSale: { ...flashSale, endsAt: endsAt || null } })
              }
            />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-ink-800">Products</p>
            <PickerEditor
              selectedIds={flashSale.productIds}
              onChange={(productIds) =>
                onChange({ type: "FLASH_SALE", flashSale: { ...flashSale, productIds } })
              }
              options={productOptions}
              addLabel="Add a product…"
            />
          </div>
        </div>
      );
    }

    // Product membership for these rails is owned by Product Create/Edit
    // (Homepage Placement), not by a second picker here. New Arrival is fully
    // automatic. Visibility, order, heading, subtitle and product count for
    // these sections are still edited in the Homepage Manager.
    case "TRENDING_PRODUCTS":
    case "NEW_ARRIVALS":
    case "BEST_SELLERS":
      return (
        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 text-sm text-ink-600">
          <p className="font-semibold text-ink-800">Products are chosen on each product</p>
          <p className="mt-1">
            {content.type === "NEW_ARRIVALS" ? (
              <>
                New Arrival is automatic — it always shows the newest active products, so there is
                nothing to pick here.
              </>
            ) : (
              <>
                Open a product and use <span className="font-medium">Homepage Placement</span> to add
                it to this section and set its priority.
              </>
            )}
          </p>
          <Link
            href="/admin/products"
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 underline-offset-2 hover:underline"
          >
            Go to Products
          </Link>
        </div>
      );

    case "FEATURED_CATEGORIES":
      return (
        <PickerEditor
          selectedIds={content.categoryIds}
          onChange={(categoryIds) => onChange({ type: "FEATURED_CATEGORIES", categoryIds })}
          options={categoryOptions}
          addLabel="Add a category…"
        />
      );

    case "BRAND_SHOWCASE":
      return (
        <PickerEditor
          selectedIds={content.brandIds}
          onChange={(brandIds) => onChange({ type: "BRAND_SHOWCASE", brandIds })}
          options={brandOptions}
          addLabel="Add a brand…"
        />
      );
  }
}
