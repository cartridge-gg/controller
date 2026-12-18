import { ErrorCode } from "@cartridge/controller-wasm";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedSessionPolicies } from "@/hooks/session";
// CreateSession must load before the test providers, which mock
// @/hooks/connection for anything imported after them.
import { CreateSession } from "./CreateSession";
import { renderWithProviders } from "@/test/mocks/providers";
import type Controller from "@/utils/controller";

vi.mock("@/components/Fees", () => ({
  Fees: ({ maxFee }: { maxFee?: { overall_fee: string } }) => (
    <div data-testid="fees">{maxFee?.overall_fee}</div>
  ),
}));

// Unverified, so the summary step (not the spending-limit page) is shown.
const policies: ParsedSessionPolicies = {
  verified: false,
  contracts: {
    "0x0124aeb495b947201f5fac96fd1138e326ad86195b98df6dec9009158a533b49": {
      methods: [
        {
          name: "approve",
          entrypoint: "approve",
          spender: "0x123",
          amount: "1000",
          authorized: true,
          id: "approve",
        },
      ],
    },
  },
};

const approveExecutionRequired = {
  code: ErrorCode.ApproveExecutionRequired,
  message: "Approve execution requires user authorization",
  data: JSON.stringify({ fee_estimate: { overall_fee: "0x2a" } }),
};

describe("CreateSession token approvals without a paymaster", () => {
  let onConnect: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onConnect = vi.fn();
  });

  const render = (createSession: ReturnType<typeof vi.fn>) =>
    renderWithProviders(
      <CreateSession policies={policies} onConnect={onConnect} />,
      {
        connection: {
          controller: { createSession } as unknown as Controller,
          origin: "https://game.example",
        },
      },
    );

  const submit = () => {
    fireEvent.click(screen.getByText(/are not verified/i)); // consent
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
  };

  it("asks the user to pay for the approvals, then creates the session", async () => {
    const createSession = vi
      .fn()
      .mockRejectedValueOnce(approveExecutionRequired)
      .mockResolvedValue({});
    render(createSession);

    submit();

    const pay = await screen.findByRole("button", { name: /approve and pay/i });
    expect(screen.getByTestId("fees")).toHaveTextContent("0x2a");
    expect(onConnect).not.toHaveBeenCalled();

    fireEvent.click(pay);

    await waitFor(() => expect(onConnect).toHaveBeenCalledTimes(1));
    expect(createSession).toHaveBeenNthCalledWith(
      1,
      "https://game.example",
      expect.anything(),
      expect.anything(),
      { authorizeUserExecution: undefined },
    );
    expect(createSession).toHaveBeenNthCalledWith(
      2,
      "https://game.example",
      expect.anything(),
      expect.anything(),
      { authorizeUserExecution: true },
    );
  });

  it("goes back to the summary without paying", async () => {
    const createSession = vi.fn().mockRejectedValue(approveExecutionRequired);
    render(createSession);

    submit();
    fireEvent.click(await screen.findByRole("button", { name: /back/i }));

    expect(
      await screen.findByRole("button", { name: /continue/i }),
    ).toBeInTheDocument();
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(onConnect).not.toHaveBeenCalled();
  });
});
