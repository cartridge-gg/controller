import { UIProvider } from "@cartridge/controller-ui";
import type { ControllerQuery } from "@cartridge/controller-ui/utils/api/cartridge";
import { render, screen } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  type QueryObserverResult,
} from "react-query";
import { constants } from "starknet";
import { vi } from "vitest";
import { SIGNER_CHANGES_DISABLED_MESSAGE } from "./signer-changes";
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

it("disables adding and removing signers, and says it is temporary", () => {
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

  expect(screen.getByRole("status")).toHaveTextContent(
    SIGNER_CHANGES_DISABLED_MESSAGE,
  );
  expect(screen.getByRole("button", { name: /add signer/i })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: /delete|remove/i }),
  ).not.toBeInTheDocument();
});
