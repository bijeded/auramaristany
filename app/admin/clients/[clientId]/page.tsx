import { notFound } from "next/navigation";
import { getClientDetail } from "@/lib/admin/clients-queries";
import { ClientDetailTabs } from "@/components/admin/ClientDetailTabs";
import { requireAdminPage } from "@/lib/admin/auth";

export default async function AdminClientDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  await requireAdminPage();
  const { clientId } = await params;
  const detail = await getClientDetail(clientId);
  if (!detail) notFound();
  return <ClientDetailTabs detail={detail} />;
}
