import { AppWizardForm } from "@/components/AppWizardForm";

export default async function EditAppPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AppWizardForm mode="edit" editSlug={decodeURIComponent(slug)} />;
}
