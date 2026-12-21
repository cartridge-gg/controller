import { useEffect, useState } from "react";
import {
  Button,
  Drawer,
  DrawerContent,
  Input,
  KeyIcon,
} from "@cartridge/controller-ui";
import { AuthOption } from "@cartridge/controller";
import { ErrorAlert } from "@/components/ErrorAlert";
import { parseStarkPrivateKey, STARK_KEY_AUTH } from ".";

export interface StarkKeyFormDrawerProps {
  isOpen: boolean;
  isLoading: boolean;
  onClose: () => void;
  onSubmit: (authenticationMode?: AuthOption, privateKey?: string) => void;
}

export function StarkKeyFormDrawer({
  isOpen = true,
  isLoading,
  onClose,
  onSubmit,
}: StarkKeyFormDrawerProps) {
  const [privateKey, setPrivateKey] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);

  // The key never outlives the drawer.
  useEffect(() => {
    setPrivateKey("");
    setKeyError(null);
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!privateKey.trim()) {
      setKeyError("Private key is required");
      return;
    }
    const parsed = parseStarkPrivateKey(privateKey);
    if (!parsed) {
      setKeyError("Enter a Stark private key in hex, such as 0x1234…");
      return;
    }

    onSubmit(STARK_KEY_AUTH, parsed);
  };

  const handleClose = (event?: Event) => {
    if (!isOpen) return; // avoid closing if another drawer is opening
    event?.preventDefault();
    onClose?.();
  };

  return (
    <Drawer isOpen={isOpen} onClose={handleClose}>
      <DrawerContent
        title="Log In with Private Key"
        icon={<KeyIcon variant="solid" />}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="stark-private-key"
              className="text-xs font-medium text-foreground-400"
            >
              Stark private key
            </label>
            <Input
              id="stark-private-key"
              type="password"
              value={privateKey}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                setPrivateKey(e.target.value);
                setKeyError(null);
              }}
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              disabled={isLoading}
            />
          </div>

          {keyError && <p className="text-sm text-destructive">{keyError}</p>}

          <ErrorAlert
            title="Only enter your key at x.cartridge.gg"
            description="The key signs in this browser and is not stored or sent anywhere. Anyone who has it controls the account."
            variant="warning"
            className="mt-2"
            isExpanded
          />

          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={isLoading}
              className="flex-1"
              id="primary-button"
              isLoading={isLoading}
            >
              Log In
            </Button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
