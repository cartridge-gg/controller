import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ec } from "starknet";
import {
  isStarkKeyLogin,
  parseStarkPrivateKey,
  useStarkKeyAuthentication,
} from ".";

const PRIVATE_KEY =
  "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd";
const PUBLIC_KEY = ec.starkCurve.getStarkKey(PRIVATE_KEY);

describe("parseStarkPrivateKey", () => {
  it("reads hex with or without 0x, any case, with spaces around", () => {
    expect(parseStarkPrivateKey(PRIVATE_KEY)).toBe(PRIVATE_KEY);
    expect(parseStarkPrivateKey(PRIVATE_KEY.slice(2))).toBe(PRIVATE_KEY);
    expect(parseStarkPrivateKey(`  ${PRIVATE_KEY.toUpperCase()}\n`)).toBe(
      PRIVATE_KEY,
    );
    expect(parseStarkPrivateKey("0x0abc")).toBe("0xabc");
  });

  it("refuses what is not a Stark private key", () => {
    for (const input of [
      "",
      "0x",
      "0x0",
      "hello",
      "twelve word seed phrase is not a key",
      `${PRIVATE_KEY}ff`,
      // The curve order itself.
      "0x800000000000010ffffffffffffffffb781126dcae7b2321e66a241adc64d2f",
    ]) {
      expect(parseStarkPrivateKey(input)).toBeUndefined();
    }
  });
});

describe("isStarkKeyLogin", () => {
  it("is the Starknet signer's option, at login only", () => {
    expect(isStarkKeyLogin("argent", true)).toBe(true);
    expect(isStarkKeyLogin("argent", false)).toBe(false);
    expect(isStarkKeyLogin("password", true)).toBe(false);
    expect(isStarkKeyLogin(undefined, true)).toBe(false);
  });
});

describe("useStarkKeyAuthentication", () => {
  const login = () =>
    renderHook(() => useStarkKeyAuthentication()).result.current.login;

  it("signs in with a key that is one of the Controller's signers", async () => {
    // The API may pad or case the public key differently.
    const padded = "0x" + PUBLIC_KEY.slice(2).padStart(64, "0").toUpperCase();
    await expect(login()(PRIVATE_KEY, ["0x77", padded])).resolves.toEqual({
      signer: { starknet: { privateKey: PRIVATE_KEY } },
    });
  });

  it("refuses a key that is not a signer", async () => {
    await expect(login()(PRIVATE_KEY, ["0x77"])).rejects.toThrow(
      "not a signer of this Controller",
    );
    await expect(login()(PRIVATE_KEY, [])).rejects.toThrow(
      "not a signer of this Controller",
    );
  });

  it("refuses an invalid key", async () => {
    await expect(login()("not a key", [PUBLIC_KEY])).rejects.toThrow(
      "Invalid private key",
    );
  });
});
