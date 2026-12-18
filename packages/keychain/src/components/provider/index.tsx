import { UpgradeProvider } from "@/components/provider/upgrade";
import { useConnectionValue } from "@/hooks/connection";
import { WalletsProvider } from "@/hooks/wallets";
import { ENDPOINT } from "@/utils/graphql";
import { Auth0Provider, Auth0ProviderOptions } from "@auth0/auth0-react";
import { mainnet, sepolia } from "@starknet-start/chains";
import { cartridge } from "@starknet-start/explorers";
import { jsonRpcProvider } from "@starknet-start/providers";
import { StarknetConfig } from "@starknet-start/react";
import { TurnkeyProvider } from "@turnkey/sdk-react";
import { PropsWithChildren, useCallback, useMemo } from "react";
import { QueryClient, QueryClientProvider, setLogger } from "react-query";
import { constants, num } from "starknet";
import { ConnectionContext } from "./connection";
import { PostHogProvider } from "./posthog";
import { TokensProvider } from "./tokens";
import { UIProvider } from "./ui";
import { FeatureProvider } from "@/hooks/features";
import { ArcadeProvider as ProfileArcadeProvider } from "@/components/provider/arcade";
import { DataProvider as ProfileDataProvider } from "@/components/provider/data";
import { ToastProvider, StarterpackProviders } from "@/context";
import { IndexerAPIProvider } from "@cartridge/controller-ui/utils/api/indexer";
import { CartridgeAPIProvider } from "@cartridge/controller-ui/utils/api/cartridge";
import { MarketplaceClientProvider } from "@cartridge/arcade/marketplace/react";
import { IdentityProvider } from "@/components/identity/provider";
import { CreditsProvider } from "@/components/credits/provider";
import { WithdrawProvider } from "@/components/withdraw/provider";
import { ErrorBoundary } from "../ErrorBoundary";
import { SpinnerIcon } from "@cartridge/controller-ui";
import { isFinalApiError } from "@/utils/rate-limit";

// The Cartridge API refuses every operation outside Controller sign-in, and
// screens still ask for some of them: don't log each refusal as an error.
setLogger({
  log: console.log,
  warn: console.warn,
  error: (error: unknown) => {
    if (!isFinalApiError(error)) console.error(error);
  },
});

export function Provider({ children }: PropsWithChildren) {
  const connection = useConnectionValue();

  const rpc = useCallback(() => {
    let nodeUrl;
    switch (connection.controller?.chainId()) {
      case constants.StarknetChainId.SN_MAIN:
        nodeUrl = import.meta.env.VITE_RPC_MAINNET;
        break;
      case constants.StarknetChainId.SN_SEPOLIA:
        nodeUrl = import.meta.env.VITE_RPC_SEPOLIA;
        break;
      default:
        nodeUrl = connection.rpcUrl;
    }
    return { nodeUrl };
  }, [connection.rpcUrl, connection.controller]);

  const defaultChainId = useMemo(() => {
    return num.toBigInt(connection.controller?.chainId() || 0);
  }, [connection.controller]);

  const marketplaceConfig = useMemo(
    () => ({
      chainId:
        (connection.controller?.chainId() as constants.StarknetChainId) ||
        constants.StarknetChainId.SN_MAIN,
      defaultProject: connection.project || undefined,
    }),
    [connection.controller, connection.project],
  );

  // Keep the provider tree mounted while preset config is (re)loading.
  // Previously this branch short-circuited with a spinner, which unmounted
  // every child provider — orphaning in-flight async work and wiping
  // globals like window.keychain_wallets. Any new flow that touches state
  // across this boundary (e.g. OAuth redirect restoring searchParams)
  // would hit the same class of bug. Rendering the spinner inside the
  // tree preserves provider lifetimes across config reloads.
  const body = connection.isConfigLoading ? (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      <SpinnerIcon className="animate-spin text-muted-foreground" size="lg" />
    </div>
  ) : (
    children
  );

  return (
    <FeatureProvider>
      <CartridgeAPIProvider url={ENDPOINT}>
        <IndexerAPIProvider credentials="omit">
          <QueryClientProvider client={queryClient}>
            <ConnectionContext.Provider value={connection}>
              <TurnkeyProvider config={turnkeyConfig}>
                <Auth0Provider {...auth0Config}>
                  <WalletsProvider>
                    <PostHogProvider>
                      <ErrorBoundary>
                        <UpgradeProvider
                          controller={connection.controller}
                          chains={connection.configuredChains}
                        >
                          <UIProvider>
                            <StarknetConfig
                              explorer={cartridge}
                              chains={[sepolia, mainnet]}
                              defaultChainId={defaultChainId}
                              provider={jsonRpcProvider({ rpc })}
                            >
                              <ToastProvider>
                                <TokensProvider>
                                  <ProfileArcadeProvider disabled={true}>
                                    <MarketplaceClientProvider
                                      config={marketplaceConfig}
                                    >
                                      <ProfileDataProvider>
                                        <StarterpackProviders>
                                          <IdentityProvider>
                                            <CreditsProvider>
                                              <WithdrawProvider>
                                                {body}
                                              </WithdrawProvider>
                                            </CreditsProvider>
                                          </IdentityProvider>
                                        </StarterpackProviders>
                                      </ProfileDataProvider>
                                    </MarketplaceClientProvider>
                                  </ProfileArcadeProvider>
                                </TokensProvider>
                              </ToastProvider>
                            </StarknetConfig>
                          </UIProvider>
                        </UpgradeProvider>
                      </ErrorBoundary>
                    </PostHogProvider>
                  </WalletsProvider>
                </Auth0Provider>
              </TurnkeyProvider>
            </ConnectionContext.Provider>
          </QueryClientProvider>
        </IndexerAPIProvider>
      </CartridgeAPIProvider>
    </FeatureProvider>
  );
}

// A refusal or a rate limit is final (isFinalApiError): retrying it, or
// fetching it again whenever the window regains focus, only spends more of
// the per-client budget. Focus moves between the game and the keychain all
// the time. Other errors keep the default three retries and focus refetch.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 20,
      retry: (failureCount, error) =>
        failureCount < 3 && !isFinalApiError(error),
      refetchOnWindowFocus: (query) => !isFinalApiError(query.state.error),
    },
  },
});

const turnkeyConfig = {
  apiBaseUrl: import.meta.env.VITE_TURNKEY_BASE_URL!,
  defaultOrganizationId: import.meta.env.VITE_TURNKEY_ORGANIZATION_ID!,
  /// This doesn't matter as we never use the WebAuthn
  rpId: "http://localhost",
  iframeUrl: import.meta.env.VITE_TURNKEY_IFRAME_URL,
};

const auth0Config: Auth0ProviderOptions = {
  domain: import.meta.env.VITE_AUTH0_DOMAIN!,
  clientId: import.meta.env.VITE_AUTH0_CLIENT_ID!,
  authorizationParams: {
    redirect_uri: window.location.origin,
  },
};
