import { redirect } from "next/navigation";
import { ConnectionsScreen } from "@/features/settings/connections-screen";
import { getConnectionsPage } from "@/lib/actions/mcp";

export default async function ConnectionsSettingsPage() {
  const page = await getConnectionsPage();

  if (!page.ok) {
    redirect("/login");
  }

  return <ConnectionsScreen mcpUrl={page.mcpUrl} connections={page.connections} />;
}
