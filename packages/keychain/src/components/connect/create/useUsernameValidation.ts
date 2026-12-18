import { useConnection } from "@/hooks/connection";
import { CredentialMetadata } from "@cartridge/controller-ui/utils/api/cartridge";
import { useEffect, useRef, useState } from "react";
import { ACCOUNT_NOT_FOUND_MESSAGE, SIGNUP_ENABLED } from "./signup";
import { fetchController } from "./utils";

export type ValidationState = {
  /** The username this result is for: the lookup runs after typing pauses,
   * so it can lag behind the input field. */
  username?: string;
  status: "idle" | "validating" | "valid" | "invalid";
  signers?: CredentialMetadata[];
  error?: Error;
  exists?: boolean;
};

export function useUsernameValidation(username: string) {
  const { chainId } = useConnection();
  const [validation, setValidation] = useState<ValidationState>({
    status: "idle",
  });
  const validationController = useRef<AbortController>(undefined);

  useEffect(() => {
    const update = (state: ValidationState) =>
      setValidation({ ...state, username });

    if (!username) {
      update({ status: "idle" });
      return;
    }

    // Basic validation checks
    try {
      if (username.length < 3) {
        update({
          status: "invalid",
          error: new Error("Username must be at least 3 characters"),
        });
        return;
      }

      if (username.split(" ").length > 1) {
        update({
          status: "invalid",
          error: new Error("Username cannot contain spaces"),
        });
        return;
      }

      // TEMP: allow periods for login and disallow for signup below
      if (!/^[a-zA-Z0-9-.]+$/.test(username)) {
        update({
          status: "invalid",
          error: new Error(
            "Username can only contain letters, numbers, and hyphens",
          ),
        });
        return;
      }

      // Check for specific blocked username
      if (username.toLowerCase() === "bramkaselo") {
        update({
          status: "invalid",
          error: new Error(
            "Please come to the Cartridge Discord so we can help resolve your account: https://discord.com/invite/cartridge",
          ),
        });
        return;
      }
    } catch (e) {
      update({
        status: "invalid",
        error: e as Error,
      });
      return;
    }

    // Network validation
    const abortController = new AbortController();
    validationController.current?.abort();
    validationController.current = abortController;

    update({ status: "validating" });

    if (!chainId) {
      update({
        status: "invalid",
        error: new Error("No chainId"),
      });
      return;
    }

    fetchController(chainId, username, abortController.signal)
      .then((controllerQuery) => {
        if (!abortController.signal.aborted) {
          update({
            status: "valid",
            exists: true,
            signers: controllerQuery.controller?.signers?.map(
              (signer) => signer.metadata as CredentialMetadata,
            ),
          });
        }
      })
      .catch((e) => {
        if (abortController.signal.aborted) return;

        if (e.message === "ent: controller not found") {
          if (!SIGNUP_ENABLED) {
            update({
              status: "invalid",
              error: new Error(ACCOUNT_NOT_FOUND_MESSAGE),
            });
            return;
          }

          // TEMP: disallow periods for signup
          if (username.includes(".")) {
            update({
              status: "invalid",
              error: new Error(
                "Username can only contain letters, numbers, and hyphens",
              ),
            });
            return;
          }

          // TEMP: disallow longer than 19 characters for signup
          if (username.length > 19) {
            update({
              status: "invalid",
              error: new Error("Username cannot exceed 19 characters"),
            });
            return;
          }

          update({
            status: "valid",
            exists: false,
          });
        } else {
          update({
            status: "invalid",
            error: e,
          });
        }
      });

    return () => abortController.abort();
  }, [username, chainId]);

  return validation;
}
