import { UIProvider } from "@cartridge/controller-ui";
import type { ControllerQuery } from "@cartridge/controller-ui/utils/api/cartridge";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  type QueryObserverResult,
} from "react-query";
import { constants } from "starknet";
import { vi } from "vitest";
import {
  SIGNER_CHANGES_DISABLED_MESSAGE,
  SIGNER_CHANGES_ENABLED,
  TURNKEY_SIGNERS_ADDABLE,
} from "./signer-changes";
import { SignersSection } from "./signers-section";

vi.mock("@/hooks/connection", () => ({
  useConnection: () => ({
    chainId: constants.StarknetChainId.SN_MAIN,
    controller: {},
  }),
}));
vi.mock("@/context/toast", () => ({ useToast: () => ({ toast: {} }) }));
vi.mock("@/utils/signers", () => ({ isCurrentSigner: () => false }));
vi.mock("@/hooks/features", () => ({
  useFeature: () => false,
  useAdvancedView: () => false,
}));
vi.mock("@/hooks/controller", () => ({
  useController: () => ({ controller: undefined }),
}));

const passkey = (id: string) => ({
  createdAt: "2026-01-01T00:00:00Z",
  isRevoked: false,
  isOriginal: id === "original",
  metadata: {
    __typename: "WebauthnCredentials",
    webauthn: [{ id, publicKey: "0x1", AAGUID: "" }],
  },
});

it("lets an owner add a passkey or a wallet, and no Turnkey signer", async () => {
  const controllerQuery = {
    isLoading: false,
    isError: false,
    isSuccess: true,
    data: {
      controller: { signers: [passkey("original"), passkey("added")] },
    },
    refetch: vi.fn(),
  } as unknown as QueryObserverResult<ControllerQuery>;

  render(
    <QueryClientProvider client={new QueryClient()}>
      <UIProvider value={{ advancedView: false }}>
        <SignersSection controllerQuery={controllerQuery} />
      </UIProvider>
    </QueryClientProvider>,
  );

  expect(SIGNER_CHANGES_ENABLED).toBe(true);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(
    screen.queryByText(SIGNER_CHANGES_DISABLED_MESSAGE),
  ).not.toBeInTheDocument();

  const passkeysListed = screen.getAllByText("Passkey").length;
  const add = screen.getByRole("button", { name: /add signer/i });
  expect(add).not.toBeDisabled();
  fireEvent.click(add);

  // The drawer's own options: a wallet, and one more "Passkey" than the
  // signers already listed.
  expect(await screen.findByText("Wallet")).toBeInTheDocument();
  expect(screen.getAllByText("Passkey")).toHaveLength(passkeysListed + 1);
  // Signups are off: nothing that would create a Turnkey account.
  expect(TURNKEY_SIGNERS_ADDABLE).toBe(false);
  for (const label of ["SMS", "Google", "Discord"]) {
    expect(screen.queryByText(label)).not.toBeInTheDocument();
  }
});
