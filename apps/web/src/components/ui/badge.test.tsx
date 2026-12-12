/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "./badge";

describe("Badge", () => {
  it("renders plain children by default", () => {
    render(<Badge>v0.1.0</Badge>);
    expect(screen.getByText("v0.1.0")).toBeInTheDocument();
  });

  it("normalizes severity values into SEV labels", () => {
    render(<Badge variant="severity" value="sev-1" />);
    expect(screen.getByText("SEV-1")).toBeInTheDocument();
  });

  it("normalizes status values with underscores", () => {
    render(<Badge variant="status" value="AWAITING_APPROVAL" />);
    expect(screen.getByText("AWAITING APPROVAL")).toBeInTheDocument();
  });

  it("applies the primary variant class", () => {
    const { container } = render(<Badge variant="primary">LIVE</Badge>);
    expect(container.firstChild).toHaveClass("bg-primary-soft");
  });
});
