"use client";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ProviderEndpoint } from "@/domain/generations/types";
import { Check, Cloud, RefreshCw, ServerOff } from "lucide-react";
import { useRef, useState } from "react";

interface ModelPopoverProps {
  open: boolean;
  preferredEndpointId: string | null;
  selectedEndpoint: ProviderEndpoint | null;
  onOpenChange: (open: boolean) => void;
  onSelectedEndpointChange: (endpoint: ProviderEndpoint) => void;
}

interface ProviderCatalogResponse {
  endpoints: ProviderEndpoint[];
}

export function ModelPopover({
  open,
  preferredEndpointId,
  selectedEndpoint,
  onOpenChange,
  onSelectedEndpointChange,
}: ModelPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [endpoints, setEndpoints] = useState<ProviderEndpoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = async (refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        refresh ? "/api/providers/refresh" : "/api/providers/catalog",
        {
          method: refresh ? "POST" : "GET",
          headers: { accept: "application/json" },
        },
      );
      if (!response.ok) throw new Error("Hosted model catalog is unavailable");
      const catalog = (await response.json()) as ProviderCatalogResponse;
      const live = catalog.endpoints.filter(
        (endpoint) => endpoint.enabled && endpoint.health === "live",
      );
      setEndpoints(live);
      if (!selectedEndpoint && live.length > 0) {
        onSelectedEndpointChange(
          live.find((endpoint) => endpoint.id === preferredEndpointId) ?? live[0],
        );
      }
    } catch (catalogError) {
      setError(
        catalogError instanceof Error
          ? catalogError.message
          : "Hosted model catalog is unavailable",
      );
    } finally {
      setLoading(false);
    }
  };

  const triggerLabel = selectedEndpoint
    ? shortModelLabel(selectedEndpoint)
    : "Choose model";

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (nextOpen && endpoints.length === 0 && !loading) {
          void loadCatalog();
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          aria-label="Model"
          title={`Selected model: ${triggerLabel}`}
          ref={triggerRef}
          type="button"
          variant="dock"
        >
          <Cloud aria-hidden="true" size={15} strokeWidth={1.8} />
          <span>{triggerLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Model selection"
        className="model-popover"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <div className="model-popover-heading">
          <div>
            <p className="layer-kicker">Verified hosted models</p>
            <h3>Choose a generation route</h3>
          </div>
          <button
            aria-label="Refresh hosted model catalog"
            className="icon-button"
            disabled={loading}
            onClick={() => void loadCatalog(true)}
            type="button"
          >
            <RefreshCw
              aria-hidden="true"
              className={loading ? "spin" : undefined}
              size={15}
            />
          </button>
        </div>

        {loading ? (
          <div className="model-status" role="status">
            <RefreshCw aria-hidden="true" className="spin" size={17} />
            Checking live hosted routes…
          </div>
        ) : null}

        {!loading && endpoints.length > 0 ? (
          <div className="model-list" role="radiogroup" aria-label="Hosted model">
            {endpoints.map((endpoint) => {
              const checked = selectedEndpoint?.id === endpoint.id;
              return (
                <button
                  aria-checked={checked}
                  className="model-option"
                  key={endpoint.id}
                  onClick={() => {
                    onSelectedEndpointChange(endpoint);
                    onOpenChange(false);
                  }}
                  role="radio"
                  type="button"
                >
                  <span className="model-option-copy">
                    <strong>{shortModelLabel(endpoint)}</strong>
                    <span>
                      {endpoint.providerName ?? "Hugging Face"} ·{" "}
                      {quotaLabel(endpoint.quotaClass)}
                    </span>
                  </span>
                  {checked ? <Check aria-hidden="true" size={17} /> : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {!loading && endpoints.length === 0 ? (
          <div className="model-empty">
            <ServerOff aria-hidden="true" size={22} />
            <strong>No live hosted model is available</strong>
            <p>
              {error ??
                "Refresh the catalog or connect Hugging Face to use account-backed routes."}
            </p>
          </div>
        ) : null}

        <a
          className="connect-provider-link"
          href="/api/auth/huggingface/start?returnTo=/studio"
        >
          Connect Hugging Face
        </a>
      </PopoverContent>
    </Popover>
  );
}

function shortModelLabel(endpoint: ProviderEndpoint): string {
  const label = endpoint.modelId.split("/").at(-1) ?? endpoint.label;
  return label.length > 28 ? `${label.slice(0, 27)}…` : label;
}

function quotaLabel(quotaClass: ProviderEndpoint["quotaClass"]): string {
  switch (quotaClass) {
    case "monthly-credit":
      return "account credit";
    case "anonymous-daily-quota":
      return "daily guest quota";
    case "account-daily-quota":
      return "daily account quota";
    default:
      return "provider quota";
  }
}
