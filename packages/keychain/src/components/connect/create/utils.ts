import type { ContractType } from "@/hooks/session";
import { fetchData } from "@/utils/graphql";
import { retryWhenRateLimited } from "@/utils/rate-limit";
import { processControllerQuery } from "@/utils/signers";
import {
  AccountDocument,
  ControllerDocument,
  ControllerQuery,
  ControllerQueryVariables,
  type AccountQuery,
  type AccountQueryVariables,
} from "@cartridge/controller-ui/utils/api/cartridge";
import { constants } from "starknet";

export async function fetchController(
  _chainId: string,
  username: string,
  signal?: AbortSignal,
) {
  // Signing in needs this lookup, so a rate limit waits and tries again
  // instead of failing the username check or the Log In click.
  const controllerQuery = await retryWhenRateLimited(
    () =>
      fetchData<ControllerQuery, ControllerQueryVariables>(
        ControllerDocument,
        { chainId: constants.NetworkName.SN_MAIN, username },
        signal,
      ),
    signal,
  );
  return processControllerQuery(controllerQuery, _chainId);
}

export function fetchAccount(username: string, signal?: AbortSignal) {
  return fetchData<AccountQuery, AccountQueryVariables>(
    AccountDocument,
    {
      username: username,
    },
    signal,
  );
}

/**
 * Checks if the policy is required.
 * @param requiredPolicyTypes The required policy types.
 * @param type The policy type to check.
 * @returns True if the policy is required.
 */
export const isPolicyRequired = ({
  requiredPolicyTypes,
  policyType,
}: {
  /**
   * The required policy types.
   * @example ["policyType1", "policyType2"]
   */
  requiredPolicyTypes: Array<ContractType>;
  /**
   * The policy type to check.
   */
  policyType: Nullable<ContractType>;
}): boolean => {
  if (!policyType) return false;
  return requiredPolicyTypes.includes(policyType);
};

type Nullable<T> = T | null | undefined;

export enum AuthenticationStep {
  FillForm,
  ChooseMethod,
  PasswordForm,
  SmsForm,
  Pending,
  Error,
  StarkKeyForm,
}
