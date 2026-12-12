/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Sparkline } from "./sparkline";

describe("Sparkline", () => {
  it("renders an empty state when there are no points", () => {
    const { container } = render(<Sparkline points={[]} />);
    expect(container.textContent).toContain("no data");
    expect(container.querySelector("path")).toBeNull();
  });

  it("renders a line path for a series", () => {
    const points: Array<[number, number]> = [
      [0, 1],
      [1, 3],
      [2, 2],
      [3, 5],
    ];
    const { container } = render(<Sparkline points={points} />);
    const paths = container.querySelectorAll("path");
    expect(paths.length).toBeGreaterThanOrEqual(1);
    const line = paths[0]!;
    expect(line.getAttribute("d")).toMatch(/^M[\d.]+,/);
  });

  it("handles a flat series without producing NaN", () => {
    const points: Array<[number, number]> = [
      [0, 4],
      [1, 4],
      [2, 4],
    ];
    const { container } = render(<Sparkline points={points} />);
    const d = container.querySelector("path")?.getAttribute("d") ?? "";
    expect(d).not.toContain("NaN");
  });

  it("exposes an accessible trend label", () => {
    const points: Array<[number, number]> = [
      [0, 10],
      [1, 40],
    ];
    render(<Sparkline points={points} />);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", "Trend from 10.0 to 40.0");
  });
});
