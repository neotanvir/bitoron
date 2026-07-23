import SectionEditorClient from "@/components/admin/homepage/SectionEditorClient";

export default async function AdminHomepageSectionPage({
  params,
}: {
  params: Promise<{ sectionId: string }>;
}) {
  const { sectionId } = await params;
  return <SectionEditorClient id={sectionId} />;
}
