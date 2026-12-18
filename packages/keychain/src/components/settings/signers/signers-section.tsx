import {
  ControllerQuery,
  CredentialMetadata,
} from "@cartridge/controller-ui/utils/api/cartridge";

import { useConnection } from "@/hooks/connection";
import { useToast } from "@/context/toast";
import { isCurrentSigner } from "@/utils/signers";
import { JsRemoveSignerInput } from "@cartridge/controller-wasm";
import {
  Button,
  PlusIcon,
  SectionHeader,
  Skeleton,
} from "@cartridge/controller-ui";
import { useState } from "react";
import { QueryObserverResult } from "react-query";
import { constants } from "starknet";
import { AddSignerDrawer } from "./add-signer/add-signer";
import { SignerCard } from "./signer-card";
import {
  SIGNER_CHANGES_DISABLED_MESSAGE,
  SIGNER_CHANGES_ENABLED,
} from "./signer-changes";

export const SignersSection = ({
  controllerQuery,
}: {
  controllerQuery: QueryObserverResult<ControllerQuery>;
}) => {
  const { chainId, controller } = useConnection();
  const { toast } = useToast();
  const [isAddSignerOpen, setIsAddSignerOpen] = useState(false);

  const signers = controllerQuery.data?.controller?.signers;

  return (
    <section className="space-y-4">
      <SectionHeader kind="signers" />
      <div className="space-y-3">
        {controllerQuery.isLoading ? (
          <LoadingState />
        ) : controllerQuery.isError ? (
          <div>Error</div>
        ) : controller && controllerQuery.isSuccess && signers ? (
          signers.map((signer, index) => {
            const isOriginalSigner = signer.isOriginal;
            const isCurrent = isCurrentSigner(
              signer.metadata as CredentialMetadata,
              controller,
            );
            return (
              <SignerCard
                key={`${index}`}
                current={isCurrent}
                signer={signer.metadata as CredentialMetadata}
                isOriginalSigner={isOriginalSigner}
                onDelete={
                  !SIGNER_CHANGES_ENABLED || isCurrent || isOriginalSigner
                    ? undefined
                    : async () => {
                        if (isOriginalSigner) {
                          throw new Error("Cannot delete original signer");
                        }
                        let jsSigner: JsRemoveSignerInput | undefined;
                        switch (signer.metadata.__typename) {
                          case "Eip191Credentials":
                            jsSigner = {
                              type: "eip191",
                              credential: JSON.stringify(
                                signer.metadata.eip191?.[0],
                              ),
                            };
                            break;
                          case "WebauthnCredentials":
                            jsSigner = {
                              type: "webauthn",
                              credential: JSON.stringify({
                                ...signer.metadata.webauthn?.[0],
                                rpId: import.meta.env.VITE_RP_ID,
                              }),
                            };
                            break;
                          case "SIWSCredentials":
                            jsSigner = {
                              type: "siws",
                              credential: JSON.stringify(
                                signer.metadata.siws?.[0],
                              ),
                            };
                            break;
                          case "StarknetCredentials": {
                            jsSigner = {
                              type: "starknet",
                              credential: JSON.stringify(
                                signer.metadata.starknet?.[0],
                              ),
                            };
                            break;
                          }
                          default:
                            throw new Error("Unimplemented");
                        }
                        await controller?.removeSigner(jsSigner);
                        await controllerQuery.refetch();
                        toast.setting(
                          { kind: "signer", action: "deleted" },
                          true,
                        ); // disabled
                        return;
                      }
                }
              />
            );
          })
        ) : (
          <div>No data</div>
        )}
      </div>

      {!SIGNER_CHANGES_ENABLED && (
        <p
          role="status"
          className="text-xs text-foreground-300 rounded border border-background-200 bg-background-100 px-3 py-2"
        >
          {SIGNER_CHANGES_DISABLED_MESSAGE}
        </p>
      )}

      <Button
        variant="sans"
        disabled={
          !SIGNER_CHANGES_ENABLED ||
          chainId !== constants.StarknetChainId.SN_MAIN
        }
        onClick={() => setIsAddSignerOpen(true)}
      >
        <PlusIcon size="sm" variant="line" />
        {chainId === constants.StarknetChainId.SN_MAIN
          ? "Add Signer"
          : "Must be on Mainnet"}
      </Button>

      <AddSignerDrawer
        isOpen={SIGNER_CHANGES_ENABLED && isAddSignerOpen}
        onClose={() => setIsAddSignerOpen(false)}
        controllerQuery={controllerQuery}
      />
    </section>
  );
};

const LoadingState = () => {
  return (
    <div className="space-y-3">
      <Skeleton className="h-10 w-full rounded" />
    </div>
  );
};
