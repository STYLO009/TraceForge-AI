/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { InvestigateView } from "./investigate-view";

const LIST = {
  runs: [
    {
      id: "run-1",
      status: "AWAITING_APPROVAL",
      currentNode: "approval",
      llmModel: "qwen2.5-0.5b-instruct",
      tokensUsed: 2140,
      createdAt: new Date(Date.now() - 21 * 60_000).toISOString(),
      completedAt: null,
      nodeCount: 6,
      okNodeCount: 6,
      approval: { id: "appr-1", status: "PENDING", riskLevel: "HIGH", actionType: "rollback_deployment" },
      incident: { id: "inc-1", identifier: "INC-1045", title: "Inventory race", severity: "SEV-2" },
    },
  ],
  canApprove: true,
  canInvestigate: true,
};

const DETAIL = {
  run: {
    id: "run-1",
    status: "AWAITING_APPROVAL",
    graphName: "incident-investigation",
    currentNode: "approval",
    state: { rootCause: "race condition in inventory reservation path" },
    llmModel: "qwen2.5-0.5b-instruct",
    tokensUsed: 2140,
    error: null,
    createdAt: new Date(Date.now() - 21 * 60_000).toISOString(),
    completedAt: null,
    executions: ["supervisor", "detection", "investigation", "rag_research", "root_cause", "resolution"].map(
      (node, i) => ({
        id: `exec-${i}`,
        node,
        seq: 1,
        status: "OK",
        output: { summary: `${node} completed` },
        retries: 0,
        startedAt: new Date().toISOString(),
        durationMs: 900,
      }),
    ),
  },
  approval: {
    id: "appr-1",
    status: "PENDING",
    actionType: "rollback_deployment",
    actionPayload: { service: "inventory-service", toVersion: "v3.8.1" },
    riskLevel: "HIGH",
    requestedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
    requestedBy: "agent",
    decidedAt: null,
    decisionReason: null,
  },
  incident: {
    id: "inc-1",
    identifier: "INC-1045",
    title: "Inventory race",
    severity: "SEV-2",
    status: "AWAITING_APPROVAL",
    rootCause: "race condition in inventory reservation path",
    hypotheses: { tags: ["lock-contention", "cache-stampede"] },
    affectedServices: ["inventory-service"],
  },
  canApprove: true,
};

function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST") {
        return { ok: true, status: 200, json: async () => ({ run: { status: "APPROVED" } }) };
      }
      if (url.includes("/api/agent-runs/run-1")) {
        return { ok: true, status: 200, json: async () => DETAIL };
      }
      return { ok: true, status: 200, json: async () => LIST };
    }),
  );
}

describe("InvestigateView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubFetch();
  });

  it("renders the node timeline with pending stages and incident context", async () => {
    render(<InvestigateView />);

    expect(await screen.findByText("INC-1045")).toBeInTheDocument();
    // wait for the detail panel (separate fetch) before asserting the timeline
    expect(await screen.findByText("Node timeline")).toBeInTheDocument();
    // executed nodes
    expect(screen.getByText("Supervisor")).toBeInTheDocument();
    expect(screen.getByText("Resolution")).toBeInTheDocument();
    // stages that have not run yet are shown honestly as pending
    expect(screen.getByText("Approval")).toBeInTheDocument();
    expect(screen.getAllByText("pending").length).toBeGreaterThan(0);
    expect(screen.getByText(/race condition in inventory/i)).toBeInTheDocument();
    expect(screen.getByText("lock-contention")).toBeInTheDocument();
  });

  it("shows the approval gate with a working approve action", async () => {
    const user = userEvent.setup();
    render(<InvestigateView />);

    expect(await screen.findByText("Human approval gate")).toBeInTheDocument();
    expect(screen.getByText("rollback_deployment")).toBeInTheDocument();
    expect(screen.getByText("inventory-service")).toBeInTheDocument();

    const approve = screen.getByRole("button", { name: /approve action/i });
    await user.click(approve);

    await waitFor(() => {
      const post = vi
        .mocked(global.fetch)
        .mock.calls.find(([, init]) => init?.method === "POST");
      expect(post).toBeTruthy();
      expect(String(post![0])).toContain("/api/agent-runs/run-1/decision");
      expect(String(post![1]?.body)).toContain("APPROVED");
    });
  });

  it("records a rejection with a reason", async () => {
    const user = userEvent.setup();
    render(<InvestigateView />);

    expect(await screen.findByText("Human approval gate")).toBeInTheDocument();
    await user.type(
      screen.getByLabelText(/decision reason/i),
      "rollback verified in staging",
    );
    await user.click(screen.getByRole("button", { name: /^reject/i }));

    await waitFor(() => {
      const post = vi
        .mocked(global.fetch)
        .mock.calls.find(([, init]) => init?.method === "POST");
      expect(post).toBeTruthy();
      const body = String(post![1]?.body);
      expect(body).toContain("REJECTED");
      expect(body).toContain("rollback verified in staging");
    });
  });
});
