/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.fn();
const refresh = vi.fn();
const signIn = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => signIn(...args),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.ComponentProps<"a">) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

import { LoginFormWrapped } from "./login-form";

function stubProviders() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("/api/auth/providers")) {
        return {
          ok: true,
          json: async () => ({
            providers: [
              { id: "google", name: "Google", enabled: false },
              { id: "github", name: "GitHub", enabled: false },
            ],
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    }),
  );
}

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubProviders();
  });

  it("shows a client-side validation error for empty input", async () => {
    const user = userEvent.setup();
    render(<LoginFormWrapped />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(/enter a valid email and your password/i),
    ).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("submits credentials and redirects on success", async () => {
    signIn.mockResolvedValue({ error: null, ok: true, status: 200, url: "/dashboard" });
    const user = userEvent.setup();
    render(<LoginFormWrapped />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument(),
    );

    await user.type(screen.getByLabelText(/email/i), "owner@traceforge.dev");
    await user.type(screen.getByLabelText(/^password/i), "Traceforge!Demo1");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "owner@traceforge.dev",
      password: "Traceforge!Demo1",
      callbackUrl: "/dashboard",
      redirect: false,
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });

  it("surfaces a friendly error when credentials are rejected", async () => {
    signIn.mockResolvedValue({ error: "CredentialsSignin", ok: false, status: 401 });
    const user = userEvent.setup();
    render(<LoginFormWrapped />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument(),
    );

    await user.type(screen.getByLabelText(/email/i), "owner@traceforge.dev");
    await user.type(screen.getByLabelText(/^password/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid email or password/i,
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("links to the forgot-password flow", async () => {
    render(<LoginFormWrapped />);
    const link = await screen.findByRole("link", { name: /forgot password/i });
    expect(link).toHaveAttribute("href", "/forgot-password");
  });
});
