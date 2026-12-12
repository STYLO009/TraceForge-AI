/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.ComponentProps<"a">) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

import { ExplainabilityStudio } from "./explainability-view";

const PREDICTIONS = {
  predictions: [
    {
      id: "pred-1",
      modelName: "isolation-forest",
      modelVersion: "1.2.0",
      score: 0.97,
      isAnomaly: true,
      inferenceLatencyMs: 3.8,
      features: { latency_p99_ms: 761.4, error_rate: 0.151 },
      createdAt: new Date().toISOString(),
      simulated: true,
      service: { id: "svc-1", name: "inventory-service", kind: "service" },
      incident: {
        id: "inc-1",
        identifier: "INC-1041",
        title: "Retry storm",
        severity: "SEV-1",
      },
      explanation: {
        id: "exp-1",
        method: "shap",
        baseValue: 0.12,
        contributions: [
          { feature: "latency_p99_ms", value: 0.41, direction: "pushes toward anomaly" },
          { feature: "cache_hit_ratio", value: -0.04, direction: "pushes toward normal" },
        ],
        summary: "Sustained p99 latency dominates the anomaly score.",
        meta: { shapVersion: "0.54.1" },
        createdAt: new Date().toISOString(),
      },
    },
    {
      id: "pred-2",
      modelName: "isolation-forest",
      modelVersion: "1.2.0",
      score: 0.14,
      isAnomaly: false,
      inferenceLatencyMs: 3.2,
      features: { latency_p99_ms: 187.2 },
      createdAt: new Date().toISOString(),
      simulated: true,
      service: { id: "svc-2", name: "checkout-service", kind: "service" },
      incident: null,
      explanation: null,
    },
  ],
  stats: { anomalyCount: 1, totalCount: 2, explainedCount: 1 },
};

function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => PREDICTIONS,
    })),
  );
}

describe("ExplainabilityStudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubFetch();
  });

  it("renders SHAP contributions with base value and summary", async () => {
    render(<ExplainabilityStudio />);

    expect((await screen.findAllByText("inventory-service")).length).toBeGreaterThan(0);
    expect(
      await screen.findByText("base value 0.12 → score 0.97"),
    ).toBeInTheDocument();
    // feature names appear in both the waterfall and the observed-values grid
    expect(screen.getAllByText("latency_p99_ms").length).toBeGreaterThan(0);
    expect(screen.getAllByText("cache_hit_ratio").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Sustained p99 latency dominates/i),
    ).toBeInTheDocument();
    // evidence link to the linked incident
    expect(screen.getByText("INC-1041")).toBeInTheDocument();
  });

  it("switches to a prediction without an explanation honestly", async () => {
    const user = userEvent.setup();
    render(<ExplainabilityStudio />);

    expect((await screen.findAllByText("inventory-service")).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /checkout-service/ }));

    expect(await screen.findByText("No explanation persisted")).toBeInTheDocument();
    // pred-1's SHAP summary must be gone
    expect(screen.queryByText(/Sustained p99 latency/)).not.toBeInTheDocument();
  });

  it("shows an honest empty state when no predictions exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ predictions: [], stats: { anomalyCount: 0, totalCount: 0, explainedCount: 0 } }),
      })),
    );
    render(<ExplainabilityStudio />);
    expect(await screen.findByText("No predictions yet")).toBeInTheDocument();
  });

  it("surfaces API errors instead of rendering fake data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: "Sign in required." } }),
      })),
    );
    render(<ExplainabilityStudio />);
    expect(await screen.findByText("Sign in required.")).toBeInTheDocument();
  });
});
