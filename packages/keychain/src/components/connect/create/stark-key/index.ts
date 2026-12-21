import { useCallback } from "react";
import { Signer } from "@cartridge/controller-wasm";
import { AuthOption } from "@cartridge/controller";
import { ec, num } from "starknet";
import { LoginResponse } from "../useCreateController";

// A Controller owned by a plain Stark key lists a `StarknetCredentials`
// signer, which `credentialToAuth` names "argent": the SDK's `AuthOption` has
// no name of its own for it, and no Argent wallet login exists. At login that
// option is the Stark key login: the owner pastes the private key.
export const STARK_KEY_AUTH: AuthOption = "argent";

export const STARK_KEY_LABEL = "Private Key";

export const isStarkKeyLogin = (
  option: AuthOption | undefined,
  isLogin: boolean | undefined,
) => !!isLogin && option === STARK_KEY_AUTH;

// The order of the Stark curve: a private key is a scalar below it.
const STARK_CURVE_ORDER = BigInt(
  "0x800000000000010ffffffffffffffffb781126dcae7b2321e66a241adc64d2f",
);

/**
 * Reads a pasted Stark private key: hex, with or without `0x`. Returns it as
 * `0x`-prefixed hex, or undefined when it is not a valid key.
 */
export function parseStarkPrivateKey(input: string): string | undefined {
  const trimmed = input.trim().toLowerCase();
  const hex = trimmed.startsWith("0x") ? trimmed.slice(2) : trimmed;
  if (!/^[0-9a-f]{1,64}$/.test(hex)) {
    return undefined;
  }
  const scalar = BigInt(`0x${hex}`);
  if (scalar === 0n || scalar >= STARK_CURVE_ORDER) {
    return undefined;
  }
  return num.toHex(scalar);
}

export function useStarkKeyAuthentication() {
  // The key is checked against the Controller's Stark key signers here, so a
  // wrong key is refused before anything is signed. It is handed to the
  // signer and kept nowhere else.
  const login = useCallback(
    async (
      privateKeyInput: string,
      signerPublicKeys: string[],
    ): Promise<LoginResponse> => {
      const privateKey = parseStarkPrivateKey(privateKeyInput);
      if (!privateKey) {
        throw new Error("Invalid private key");
      }
      const publicKey = BigInt(ec.starkCurve.getStarkKey(privateKey));
      const isOwner = signerPublicKeys.some((candidate) => {
        try {
          return BigInt(candidate) === publicKey;
        } catch {
          return false;
        }
      });
      if (!isOwner) {
        throw new Error("This private key is not a signer of this Controller");
      }

      const signer: Signer = { starknet: { privateKey } };
      return { signer };
    },
    [],
  );

  return { login };
}
