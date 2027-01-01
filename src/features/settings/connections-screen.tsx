"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SettingsSection } from "@/features/settings/settings-section";
import { Button } from "@/components/ui/button";
import {
  createAgentApiKey,
  getConnectionsPage,
  revokeAgentConnection,
  type ConnectionView,
} from "@/lib/actions/mcp";

export function ConnectionsScreen({
  mcpUrl,
  connections: initialConnections,
}: {
  mcpUrl: string;
  connections: ConnectionView[];
}) {
  const t = useTranslations("SettingsPage");
  const [connections, setConnections] = useState(initialConnections);
  const [copied, setCopied] = useState(false);
  const [keyName, setKeyName] = useState("CLI");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function copyUrl() {
    await navigator.clipboard.writeText(mcpUrl);
    setCopied(true);
  }

  async function revoke(id: string) {
    setPending(true);
    setError(null);
    const result = await revokeAgentConnection(id);
    setPending(false);
    if (!result.ok) {
      setError(t("connections.errors.failed"));
      return;
    }
    setConnections((current) => current.filter((connection) => connection.id !== id));
  }

  async function createKey() {
    setPending(true);
    setError(null);
    const result = await createAgentApiKey(keyName);
    setPending(false);
    if (!result.ok) {
      setError(t(`connections.errors.${result.error}`));
      return;
    }
    setCreatedKey(result.apiKey);
    const refreshed = await getConnectionsPage();
    if (refreshed.ok) {
      setConnections(refreshed.connections);
    }
  }

  return (
    <div className="space-y-6">
      <SettingsSection title={t("connectionsTitle")} body={t("connectionsBody")}>
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">{t("connections.mcpUrl")}</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-bg px-3 py-2 text-xs">
                {mcpUrl}
              </code>
              <Button type="button" variant="secondary" onClick={() => void copyUrl()}>
                {copied ? t("connections.copied") : t("connections.copy")}
              </Button>
            </div>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>{t("connections.stepPlugins")}</li>
            <li>{t("connections.stepAdd")}</li>
            <li>{t("connections.stepOauth")}</li>
            <li>{t("connections.stepAllow")}</li>
          </ol>
        </div>
      </SettingsSection>

      <SettingsSection title={t("connections.agentsTitle")} body={t("connections.agentsBody")}>
        {connections.length === 0 ? (
          <p className="text-sm text-muted">{t("connections.empty")}</p>
        ) : (
          <ul className="space-y-3">
            {connections.map((connection) => (
              <li
                key={connection.id}
                className="flex flex-col gap-3 rounded-lg border border-line bg-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium">{connection.name}</p>
                  <p className="text-xs text-muted">
                    {connection.kind === "apiKey"
                      ? t("connections.apiKey")
                      : t("connections.oauth")}
                    {connection.scopes.length > 0 ? ` · ${connection.scopes.join(", ")}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => void revoke(connection.id)}
                >
                  {t("connections.disconnect")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>

      <SettingsSection title={t("connections.keyTitle")} body={t("connections.keyBody")}>
        <div className="space-y-3">
          <input
            value={keyName}
            onChange={(event) => setKeyName(event.target.value)}
            className="h-10 w-full rounded-md border border-line bg-bg px-3 text-sm"
          />
          <Button type="button" disabled={pending} onClick={() => void createKey()}>
            {t("connections.createKey")}
          </Button>
          {createdKey ? (
            <p className="break-all rounded-md border border-line bg-bg px-3 py-2 font-mono text-xs">
              {createdKey}
            </p>
          ) : null}
        </div>
      </SettingsSection>

      {error ? (
        <p className="text-sm text-rose" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
