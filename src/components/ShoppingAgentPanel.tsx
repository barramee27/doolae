import { type FormEvent, useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

interface Props {
  userId: string;
}

type Category =
  | "mask"
  | "air_purifier"
  | "replacement_filter"
  | "aqi_monitor"
  | "nasal_eye_care"
  | "car_cabin_filter"
  | "window_seal";

type AgentMode = "monitor_only" | "approval_required" | "auto_purchase";

function extractError(err: unknown, fallback: string): string {
  if (err instanceof ConvexError) {
    return typeof err.data === "string" ? err.data : JSON.stringify(err.data);
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function formatMoney(amount: number | undefined, currency: string): string {
  if (amount === undefined) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "THB" || currency === "JPY" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function availabilityPill(avail?: string): { label: string; cls: string } {
  switch (avail) {
    case "in_stock":
      return { label: "In Stock", cls: "pill pill-good" };
    case "low_stock":
      return { label: "Low Stock", cls: "pill pill-warn" };
    case "preorder":
      return { label: "Pre-order", cls: "pill pill-info" };
    case "out_of_stock":
      return { label: "Out of Stock", cls: "pill pill-danger" };
    default:
      return { label: "Unchecked", cls: "pill" };
  }
}

function orderStatusPill(status: string): string {
  if (
    status === "ordered" ||
    status === "shipped" ||
    status === "delivered" ||
    status === "dry_run_completed"
  ) {
    return "pill pill-good";
  }
  if (
    status === "awaiting_approval" ||
    status === "awaiting_checkout_provider" ||
    status === "processing"
  ) {
    return "pill pill-warn";
  }
  if (status === "failed" || status === "rejected" || status === "cancelled") {
    return "pill pill-danger";
  }
  return "pill";
}

const CATEGORY_LABELS: Record<Category, string> = {
  mask: "N95 / KF94 Mask",
  air_purifier: "HEPA Air Purifier",
  replacement_filter: "Replacement Filter",
  aqi_monitor: "PM2.5 Monitor",
  nasal_eye_care: "Nasal & Eye Care",
  car_cabin_filter: "Car Cabin Filter",
  window_seal: "Window / Door Seal",
};

export function ShoppingAgentPanel({ userId }: Props) {
  const dashboard = useQuery(api.shoppingData.getShoppingDashboard, { userId });
  const seedRecommended = useMutation(api.shoppingData.seedRecommendedProducts);
  const upsertProduct = useMutation(api.shoppingData.upsertProduct);
  const updateQuickConfig = useMutation(
    api.shoppingData.updateProductQuickConfig,
  );
  const deleteProduct = useMutation(api.shoppingData.deleteProduct);
  const updateSettings = useMutation(api.shoppingData.updateAgentSettings);
  const toggleAutoPurchase = useMutation(
    api.shoppingData.toggleAutoPurchaseMode,
  );
  const cancelOrder = useMutation(api.shoppingData.cancelOrRejectOrder);

  const runAgentCheck = useAction(api.shoppingAgent.runShoppingAgentCheck);
  const approveOrder = useAction(api.shoppingAgent.approveAndExecuteOrder);
  const purchaseNow = useAction(api.shoppingAgent.purchaseProductNow);

  const [tab, setTab] = useState<"products" | "autopurchase" | "orders">(
    "products",
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [expandedProductId, setExpandedProductId] =
    useState<Id<"shoppingProducts"> | null>(null);

  // Add Product form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<Category>("mask");
  const [newQuery, setNewQuery] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newTargetPrice, setNewTargetPrice] = useState("");
  const [newAutoBuy, setNewAutoBuy] = useState(false);

  // Settings form state synced from query
  const [mode, setMode] = useState<AgentMode>("monitor_only");
  const [currency, setCurrency] = useState("USD");
  const [countryCode, setCountryCode] = useState("US");
  const [maxPerOrder, setMaxPerOrder] = useState("100");
  const [maxMonthly, setMaxMonthly] = useState("300");
  const [cooldownHours, setCooldownHours] = useState("72");
  const [aqiTrigger, setAqiTrigger] = useState("");
  const [dryRunOnly, setDryRunOnly] = useState(true);
  const [scheduled, setScheduled] = useState(false);
  const [triggerPriceDrop, setTriggerPriceDrop] = useState(true);
  const [triggerHighAqi, setTriggerHighAqi] = useState(true);
  const [triggerRestock, setTriggerRestock] = useState(false);
  const [allowedMerchants, setAllowedMerchants] = useState("");
  const [blockedMerchants, setBlockedMerchants] = useState("");

  useEffect(() => {
    if (!dashboard?.settings) return;
    const s = dashboard.settings;
    setMode(s.mode);
    setCurrency(s.currency);
    setCountryCode(s.countryCode);
    setMaxPerOrder(String(s.maxPerOrderAmount));
    setMaxMonthly(String(s.maxMonthlyBudget));
    setCooldownHours(String(s.cooldownHoursPerProduct));
    setAqiTrigger(
      s.aqiTriggerThreshold !== undefined ? String(s.aqiTriggerThreshold) : "",
    );
    setDryRunOnly(s.dryRunOnly);
    setScheduled(s.scheduledMonitoringEnabled);
    setTriggerPriceDrop(s.triggerOnPriceDrop);
    setTriggerHighAqi(s.triggerOnHighAqi);
    setTriggerRestock(s.triggerOnRestock);
    setAllowedMerchants(s.allowedMerchants.join(", "));
    setBlockedMerchants(s.blockedMerchants.join(", "));
  }, [dashboard?.settings]);

  const handleSeedCatalog = async () => {
    setBusyKey("seed");
    setBanner(null);
    try {
      const res = await seedRecommended({ userId });
      setBanner({
        type: "ok",
        text: `Added ${res.inserted} recommended air-quality protection product(s) to your watchlist.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Failed to seed recommended products."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunAgent = async (productId?: Id<"shoppingProducts">) => {
    setBusyKey(productId ? `check:${productId}` : "check-all");
    setBanner(null);
    try {
      const res = await runAgentCheck({ userId, productId });
      setBanner({ type: "ok", text: res.summary });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Shopping agent check failed."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickToggleAutoPurchase = async () => {
    if (!dashboard) return;
    setBusyKey("toggle-auto");
    setBanner(null);
    try {
      const next = !dashboard.settings.autoPurchaseEnabled;
      const res = await toggleAutoPurchase({
        userId,
        enabled: next,
        mode: next ? "auto_purchase" : "monitor_only",
      });
      setBanner({
        type: "ok",
        text: res.autoPurchaseEnabled
          ? `Auto-Purchase Mode ACTIVATED (${res.mode}${res.dryRunOnly ? " · Dry-Run safety ON" : " · LIVE"} ).`
          : "Auto-Purchase Mode switched to monitor-only.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Failed to toggle auto-purchase mode."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey("add-product");
    setBanner(null);
    try {
      const parsedTarget = newTargetPrice.trim()
        ? Number(newTargetPrice.trim())
        : undefined;
      await upsertProduct({
        userId,
        name: newName,
        category: newCategory,
        searchQuery: newQuery || newName,
        directUrls: newUrl.trim() ? [newUrl.trim()] : [],
        targetMaxPrice: parsedTarget,
        currency: dashboard?.settings.currency ?? "USD",
        autoBuyEnabled: newAutoBuy,
      });
      setNewName("");
      setNewQuery("");
      setNewUrl("");
      setNewTargetPrice("");
      setNewAutoBuy(false);
      setShowAddForm(false);
      setBanner({
        type: "ok",
        text: "Product added to air-quality shopping watchlist.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Failed to add product."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey("save-settings");
    setBanner(null);
    try {
      await updateSettings({
        userId,
        mode,
        autoPurchaseEnabled: mode !== "monitor_only",
        currency,
        countryCode,
        maxPerOrderAmount: Number(maxPerOrder),
        maxMonthlyBudget: Number(maxMonthly),
        cooldownHoursPerProduct: Number(cooldownHours),
        aqiTriggerThreshold: aqiTrigger.trim()
          ? Number(aqiTrigger.trim())
          : null,
        dryRunOnly,
        scheduledMonitoringEnabled: scheduled,
        triggerOnPriceDrop: triggerPriceDrop,
        triggerOnHighAqi: triggerHighAqi,
        triggerOnRestock: triggerRestock,
        allowedMerchants: allowedMerchants
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        blockedMerchants: blockedMerchants
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setBanner({
        type: "ok",
        text: "Auto-Purchase Agent settings and spending guardrails saved.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Failed to save settings."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurchaseNow = async (productId: Id<"shoppingProducts">) => {
    setBusyKey(`buy:${productId}`);
    setBanner(null);
    try {
      const res = await purchaseNow({ userId, productId });
      setBanner({
        type: res.status === "failed" ? "error" : "ok",
        text:
          res.failureReason ??
          `Purchase status: ${res.status} via ${res.executor}.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Purchase execution failed."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveOrder = async (orderId: Id<"shoppingOrders">) => {
    setBusyKey(`approve:${orderId}`);
    setBanner(null);
    try {
      const res = await approveOrder({ userId, orderId });
      setBanner({
        type: res.status === "failed" ? "error" : "ok",
        text:
          res.failureReason ??
          `Order executed: ${res.status} (${res.executor}).`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: extractError(err, "Failed to execute order."),
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!dashboard) {
    return (
      <section className="card">
        <p className="section-kicker">Air-Quality Shopping Agent</p>
        <h2 className="section-title">Loading shopping agent backend…</h2>
      </section>
    );
  }

  const {
    providerConfig,
    settings,
    airQualityContext,
    budgetSummary,
    products,
    orders,
    runs,
  } = dashboard;

  const pendingApprovals = orders.filter(
    (o) =>
      o.status === "awaiting_approval" ||
      o.status === "awaiting_checkout_provider",
  ).length;

  return (
    <section className="card">
      <div className="section-header" style={{ marginBottom: 14 }}>
        <div>
          <p className="section-kicker">
            Autonomous Air-Quality Protection Commerce Agent
          </p>
          <h2 className="section-title">
            Price, Availability &amp; Auto-Purchase Agent
          </h2>
          <p className="section-sub">
            Tracks live prices and stock for N95/KF94 masks, HEPA air purifiers,
            filters &amp; monitors, finds the lowest landed price, and purchases
            automatically within your guardrails.
          </p>
        </div>

        <div className="shop-header-actions">
          <span
            className={
              settings.autoPurchaseEnabled ? "pill pill-good" : "pill pill-info"
            }
          >
            <Zap size={12} />
            {settings.autoPurchaseEnabled
              ? `Auto-Buy: ${settings.mode}${settings.dryRunOnly ? " (Dry Run)" : ""}`
              : "Monitor Only"}
          </span>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleQuickToggleAutoPurchase}
            disabled={busyKey !== null}
          >
            <Bot size={14} />
            {settings.autoPurchaseEnabled
              ? "Pause Auto-Purchase"
              : "Activate Auto-Purchase"}
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleRunAgent()}
            disabled={busyKey !== null || products.length === 0}
          >
            <RefreshCw
              size={14}
              className={busyKey === "check-all" ? "spin" : ""}
            />
            {busyKey === "check-all" ? "Checking…" : "Check All Prices"}
          </button>
        </div>
      </div>

      {/* Live context + provider bar */}
      <div className="shop-meta-strip">
        <span className="pill">
          AQI Trigger:{" "}
          {airQualityContext.aqi !== null
            ? `${airQualityContext.aqi} / ${airQualityContext.effectiveAutoBuyAqiThreshold}`
            : `Threshold ${airQualityContext.effectiveAutoBuyAqiThreshold}`}
        </span>
        <span className="pill">
          30d Budget: {formatMoney(budgetSummary.monthlySpendUsed, budgetSummary.currency)}{" "}
          / {formatMoney(budgetSummary.maxMonthlyBudget, budgetSummary.currency)}
        </span>
        <span
          className={
            providerConfig.hasSearchProvider ? "pill pill-good" : "pill pill-warn"
          }
        >
          Price Sources: {providerConfig.activePriceProviders.join(", ")}
        </span>
        <span
          className={
            providerConfig.hasLiveCheckoutExecutor
              ? "pill pill-good"
              : "pill pill-info"
          }
        >
          Checkout:{" "}
          {providerConfig.hasLiveCheckoutExecutor
            ? providerConfig.activeCheckoutExecutors.join(", ")
            : "Direct Handoff / Dry Run"}
        </span>
      </div>

      {banner && (
        <div
          className={`shop-banner ${
            banner.type === "error" ? "shop-banner-error" : "shop-banner-ok"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="shop-tabs">
        <button
          type="button"
          className={`btn btn-sm ${
            tab === "products" ? "btn-primary" : "btn-secondary"
          }`}
          onClick={() => setTab("products")}
        >
          <ShoppingBag size={14} />
          Products &amp; Best Prices ({products.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${
            tab === "autopurchase" ? "btn-primary" : "btn-secondary"
          }`}
          onClick={() => setTab("autopurchase")}
        >
          <ShieldCheck size={14} />
          Auto-Purchase Mode &amp; Guardrails
        </button>
        <button
          type="button"
          className={`btn btn-sm ${
            tab === "orders" ? "btn-primary" : "btn-secondary"
          }`}
          onClick={() => setTab("orders")}
        >
          <Sparkles size={14} />
          Orders ({orders.length})
          {pendingApprovals > 0 ? ` · ${pendingApprovals} Action` : ""} &amp;
          Runs ({runs.length})
        </button>
      </div>

      {tab === "products" && (
        <div>
          <div className="shop-toolbar">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSeedCatalog}
              disabled={busyKey !== null}
            >
              <Sparkles size={14} />
              Add Recommended Air-Quality Kit
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddForm((v) => !v)}
            >
              <Plus size={14} />
              {showAddForm ? "Close Form" : "Track Custom Product / URL"}
            </button>
          </div>

          {showAddForm && (
            <form className="shop-form" onSubmit={handleAddProduct}>
              <div className="shop-form-grid">
                <label className="shop-field">
                  <span>Product Name</span>
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. 3M Aura 9205+ N95 (20-Pack)"
                  />
                </label>
                <label className="shop-field">
                  <span>Category</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as Category)}
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="shop-field">
                  <span>Search Query</span>
                  <input
                    value={newQuery}
                    onChange={(e) => setNewQuery(e.target.value)}
                    placeholder="Keywords for Google Shopping / Amazon"
                  />
                </label>
                <label className="shop-field">
                  <span>Direct Retailer HTTPS URL (optional, no API key needed)</span>
                  <input
                    type="url"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://store.example.com/products/hepa-filter"
                  />
                </label>
                <label className="shop-field">
                  <span>Target Max Price ({settings.currency})</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={newTargetPrice}
                    onChange={(e) => setNewTargetPrice(e.target.value)}
                    placeholder="e.g. 35"
                  />
                </label>
                <label className="shop-checkbox">
                  <input
                    type="checkbox"
                    checked={newAutoBuy}
                    onChange={(e) => setNewAutoBuy(e.target.checked)}
                  />
                  <span>Allow Auto-Purchase for this product</span>
                </label>
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyKey !== null}
              >
                Save Product to Watchlist
              </button>
            </form>
          )}

          {products.length === 0 ? (
            <div className="shop-empty">
              <p>
                No air-quality products tracked yet. Click{" "}
                <strong>Add Recommended Air-Quality Kit</strong> to track N95/KF94
                masks, HEPA purifiers, replacement filters, and PM2.5 monitors, or
                add any retailer product URL directly.
              </p>
            </div>
          ) : (
            <div className="shop-product-list">
              {products.map((product) => {
                const avail = availabilityPill(product.lastAvailability);
                const expanded = expandedProductId === product._id;
                return (
                  <div key={product._id} className="shop-product-card">
                    <div className="shop-product-top">
                      <div>
                        <div className="shop-product-title-row">
                          <strong>{product.name}</strong>
                          <span className="pill">
                            {CATEGORY_LABELS[product.category]}
                          </span>
                          <span className={avail.cls}>{avail.label}</span>
                          {product.autoBuyEnabled && (
                            <span className="pill pill-good">
                              <Zap size={11} /> Auto-Buy ON
                            </span>
                          )}
                        </div>
                        {product.specsSummary && (
                          <p className="shop-muted">{product.specsSummary}</p>
                        )}
                        {product.lastCheckError && (
                          <p className="shop-warn-text">
                            {product.lastCheckError}
                          </p>
                        )}
                      </div>

                      <div className="shop-price-box">
                        <div className="shop-price-value">
                          {formatMoney(product.lastBestPrice, settings.currency)}
                        </div>
                        <div className="shop-muted">
                          {product.lastBestMerchant
                            ? `Best at ${product.lastBestMerchant}`
                            : "No live quote yet"}
                        </div>
                        {product.savingsVsHighest !== undefined && (
                          <div className="shop-savings">
                            Saves{" "}
                            {formatMoney(
                              product.savingsVsHighest,
                              settings.currency,
                            )}{" "}
                            vs highest
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shop-product-actions">
                      <label className="shop-inline-control">
                        <span>Target ({settings.currency}):</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          defaultValue={product.targetMaxPrice ?? ""}
                          placeholder="Any"
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            updateQuickConfig({
                              userId,
                              productId: product._id,
                              targetMaxPrice: val ? Number(val) : null,
                            }).catch(() => {});
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          updateQuickConfig({
                            userId,
                            productId: product._id,
                            autoBuyEnabled: !product.autoBuyEnabled,
                          })
                        }
                      >
                        {product.autoBuyEnabled
                          ? "Disable Auto-Buy"
                          : "Enable Auto-Buy"}
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleRunAgent(product._id)}
                        disabled={busyKey !== null}
                      >
                        <RefreshCw size={13} />
                        Check Price
                      </button>

                      {product.bestOffer && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handlePurchaseNow(product._id)}
                          disabled={busyKey !== null}
                        >
                          <ShoppingBag size={13} />
                          Buy Best ({formatMoney(product.bestOffer.totalLandedPrice, product.bestOffer.currency)})
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setExpandedProductId(expanded ? null : product._id)
                        }
                      >
                        {expanded
                          ? "Hide Offers"
                          : `Offers (${product.offers.length})`}
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        title="Archive product"
                        onClick={() =>
                          deleteProduct({ userId, productId: product._id })
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    {expanded && (
                      <div className="shop-offers-drawer">
                        {product.offers.length === 0 ? (
                          <p className="shop-muted">
                            No live offers fetched yet. Configure a search API
                            key or attach a direct HTTPS product URL and click{" "}
                            <strong>Check Price</strong>.
                          </p>
                        ) : (
                          <table className="shop-table">
                            <thead>
                              <tr>
                                <th>Merchant</th>
                                <th>Availability</th>
                                <th>Unit</th>
                                <th>Shipping</th>
                                <th>Landed Total</th>
                                <th>Source</th>
                                <th>Link</th>
                              </tr>
                            </thead>
                            <tbody>
                              {product.offers.map((offer) => {
                                const oAvail = availabilityPill(
                                  offer.availability,
                                );
                                return (
                                  <tr
                                    key={offer._id}
                                    className={
                                      offer.isBestOffer ? "shop-best-row" : ""
                                    }
                                  >
                                    <td>
                                      <strong>{offer.merchantName}</strong>
                                      {offer.isBestOffer && (
                                        <span
                                          className="pill pill-good"
                                          style={{ marginLeft: 6 }}
                                        >
                                          Best Price
                                        </span>
                                      )}
                                      <div className="shop-muted">
                                        {offer.title}
                                      </div>
                                    </td>
                                    <td>
                                      <span className={oAvail.cls}>
                                        {oAvail.label}
                                      </span>
                                    </td>
                                    <td>
                                      {formatMoney(
                                        offer.unitPrice,
                                        offer.currency,
                                      )}
                                    </td>
                                    <td>
                                      {offer.shippingKnown
                                        ? offer.shippingCost === 0
                                          ? "Free"
                                          : formatMoney(
                                              offer.shippingCost,
                                              offer.currency,
                                            )
                                        : "Est. 0"}
                                    </td>
                                    <td>
                                      <strong>
                                        {formatMoney(
                                          offer.totalLandedPrice,
                                          offer.currency,
                                        )}
                                      </strong>
                                    </td>
                                    <td className="mono">{offer.provider}</td>
                                    <td>
                                      <a
                                        href={offer.productUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="shop-link"
                                      >
                                        Open <ExternalLink size={12} />
                                      </a>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "autopurchase" && (
        <form className="shop-form" onSubmit={handleSaveSettings}>
          <div className="shop-form-grid">
            <label className="shop-field">
              <span>Agent Execution Mode</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as AgentMode)}
              >
                <option value="monitor_only">
                  Monitor Only (prices &amp; availability alerts)
                </option>
                <option value="approval_required">
                  Stage Best Deals for 1-Click Approval
                </option>
                <option value="auto_purchase">
                  Full Auto-Purchase Mode (hands-free within caps)
                </option>
              </select>
            </label>

            <label className="shop-field">
              <span>Budget Currency</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="USD">USD ($)</option>
                <option value="THB">THB (฿)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="SGD">SGD (S$)</option>
              </select>
            </label>

            <label className="shop-field">
              <span>Storefront Country (ISO-2)</span>
              <input
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder="US or TH"
              />
            </label>

            <label className="shop-field">
              <span>Max Per-Order Cap ({currency})</span>
              <input
                type="number"
                min="1"
                step="1"
                value={maxPerOrder}
                onChange={(e) => setMaxPerOrder(e.target.value)}
              />
            </label>

            <label className="shop-field">
              <span>Max 30-Day Monthly Budget ({currency})</span>
              <input
                type="number"
                min="1"
                step="1"
                value={maxMonthly}
                onChange={(e) => setMaxMonthly(e.target.value)}
              />
            </label>

            <label className="shop-field">
              <span>Per-Product Cooldown (hours)</span>
              <input
                type="number"
                min="1"
                max="720"
                value={cooldownHours}
                onChange={(e) => setCooldownHours(e.target.value)}
              />
            </label>

            <label className="shop-field">
              <span>Custom AQI Auto-Buy Threshold (blank = Garmin threshold)</span>
              <input
                type="number"
                min="25"
                max="500"
                value={aqiTrigger}
                onChange={(e) => setAqiTrigger(e.target.value)}
                placeholder={`Default: ${airQualityContext.personalAqiThreshold}`}
              />
            </label>

            <label className="shop-field">
              <span>Allowed Merchants (comma-separated, blank = any)</span>
              <input
                value={allowedMerchants}
                onChange={(e) => setAllowedMerchants(e.target.value)}
                placeholder="e.g. Amazon, HomePro, Official Store"
              />
            </label>

            <label className="shop-field">
              <span>Blocked Merchants (comma-separated)</span>
              <input
                value={blockedMerchants}
                onChange={(e) => setBlockedMerchants(e.target.value)}
                placeholder="e.g. unverified-reseller.example"
              />
            </label>
          </div>

          <div className="shop-toggles">
            <label className="shop-checkbox">
              <input
                type="checkbox"
                checked={dryRunOnly}
                onChange={(e) => setDryRunOnly(e.target.checked)}
              />
              <span>
                Dry-Run Safety Mode (tests full guardrail &amp; purchase flow
                without placing real orders)
              </span>
            </label>
            <label className="shop-checkbox">
              <input
                type="checkbox"
                checked={scheduled}
                onChange={(e) => setScheduled(e.target.checked)}
              />
              <span>Run scheduled background price checks automatically</span>
            </label>
            <label className="shop-checkbox">
              <input
                type="checkbox"
                checked={triggerPriceDrop}
                onChange={(e) => setTriggerPriceDrop(e.target.checked)}
              />
              <span>Trigger when best in-stock price &le; target max price</span>
            </label>
            <label className="shop-checkbox">
              <input
                type="checkbox"
                checked={triggerHighAqi}
                onChange={(e) => setTriggerHighAqi(e.target.checked)}
              />
              <span>
                Trigger when live AQI exceeds threshold (urgent air-quality
                protection)
              </span>
            </label>
            <label className="shop-checkbox">
              <input
                type="checkbox"
                checked={triggerRestock}
                onChange={(e) => setTriggerRestock(e.target.checked)}
              />
              <span>Trigger when out-of-stock product returns to stock</span>
            </label>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={busyKey !== null}
          >
            <CheckCircle2 size={14} />
            Save Auto-Purchase Guardrails
          </button>

          <p className="config-note">
            Live price search providers: set <code>SERPAPI_API_KEY</code>,{" "}
            <code>SERPER_API_KEY</code>, <code>RAINFOREST_API_KEY</code>, or{" "}
            <code>SHOPPING_CUSTOM_CATALOG_URL</code> in Convex env vars (or
            attach direct retailer HTTPS URLs to any product for zero-key
            JSON-LD/Shopify parsing). Hands-free live checkout: set{" "}
            <code>PURCHASE_EXECUTOR_WEBHOOK_URL</code> or{" "}
            <code>ZINC_API_KEY</code>.
          </p>
        </form>
      )}

      {tab === "orders" && (
        <div className="shop-orders-grid">
          <div>
            <h3 className="shop-subhead">Orders &amp; Purchase Intents</h3>
            {orders.length === 0 ? (
              <p className="shop-muted">No agent orders recorded yet.</p>
            ) : (
              <div className="shop-product-list">
                {orders.map((order) => (
                  <div key={order._id} className="shop-product-card">
                    <div className="shop-product-top">
                      <div>
                        <div className="shop-product-title-row">
                          <strong>{order.productName}</strong>
                          <span className={orderStatusPill(order.status)}>
                            {order.status}
                          </span>
                          <span className="pill">{order.executor}</span>
                        </div>
                        <p className="shop-muted">
                          {order.merchantName} · Qty {order.quantity} ·{" "}
                          {order.triggerReason}
                        </p>
                        {order.failureReason && (
                          <p className="shop-warn-text">{order.failureReason}</p>
                        )}
                      </div>
                      <div className="shop-price-box">
                        <div className="shop-price-value">
                          {formatMoney(order.totalAmount, order.currency)}
                        </div>
                        <div className="shop-muted">
                          {new Date(order.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="shop-product-actions">
                      {(order.status === "awaiting_approval" ||
                        order.status === "awaiting_checkout_provider") && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleApproveOrder(order._id)}
                            disabled={busyKey !== null}
                          >
                            Execute Order
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              cancelOrder({ userId, orderId: order._id })
                            }
                            disabled={busyKey !== null}
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      <a
                        href={order.checkoutUrl ?? order.productUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        Open Merchant Checkout <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="shop-subhead">Recent Agent Runs</h3>
            {runs.length === 0 ? (
              <p className="shop-muted">No agent check runs yet.</p>
            ) : (
              <div className="shop-product-list">
                {runs.map((run) => (
                  <div key={run._id} className="shop-product-card">
                    <div className="shop-product-title-row">
                      <span
                        className={
                          run.status === "completed"
                            ? "pill pill-good"
                            : run.status === "partial"
                              ? "pill pill-warn"
                              : "pill pill-danger"
                        }
                      >
                        {run.status}
                      </span>
                      <span className="pill">{run.trigger}</span>
                      <span className="shop-muted">
                        {new Date(run.startedAt).toLocaleString()}
                      </span>
                    </div>
                    <p style={{ margin: "8px 0 4px", fontSize: 13.5 }}>
                      {run.summary}
                    </p>
                    <p className="shop-muted">
                      Checked: {run.productsChecked} · Offers: {run.offersFound}{" "}
                      · Best deals: {run.bestDealsFound} · Auto-orders:{" "}
                      {run.ordersTriggered}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
