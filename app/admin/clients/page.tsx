import { getClientsList } from "@/lib/admin/clients-queries";
import { ClientsTable } from "@/components/admin/ClientsTable";
import { requireAdminPage } from "@/lib/admin/auth";
import { serverToday } from "@/lib/content/server-today";

export default async function AdminClientsPage() {
  await requireAdminPage();
  const rows = await getClientsList();
  const now = serverToday();
  return <ClientsTable rows={rows} now={now} />;
}
