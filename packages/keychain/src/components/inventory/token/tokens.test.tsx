import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Tokens } from "./tokens";

vi.mock("@/hooks/token", () => ({
  useTokens: () => ({
    status: "success",
    contracts: [],
    credits: {
      balance: { amount: 0, value: 0, change: 0 },
      metadata: { name: "USD", symbol: "USD", decimals: 8, address: "credit" },
    },
    tokens: [
      {
        balance: { amount: 207.4395, value: 0, change: 0 },
        metadata: {
          name: "Lords",
          symbol: "LORDS",
          decimals: 18,
          address:
            "0x0124aeb495b947201f5fac96fd1138e326ad86195b98df6dec9009158a533b49",
        },
      },
    ],
  }),
}));

describe("Tokens", () => {
  it("leaves out the USD credits row while deposits are closed", () => {
    render(
      <MemoryRouter>
        <Tokens />
      </MemoryRouter>,
    );

    expect(screen.getByText("Lords")).toBeInTheDocument();
    expect(screen.queryByText("USD")).not.toBeInTheDocument();
  });
});
