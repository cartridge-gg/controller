import { useCallback } from "react";
import { LayoutHeader, HeaderProps } from "@cartridge/controller-ui";
import { useConnection } from "@/hooks/connection";
import { useNavigation } from "@/context/navigation";
import { useCreditsContext } from "@/components/credits/provider";
import { useWithdrawContext } from "@/components/withdraw/provider";
import { CREDITS_DEPOSIT_ENABLED } from "@/components/connect/create/signup";

export type NavigationHeaderProps = {
  // Navigation props
  onClose?: () => void;

  // Manual overrides
  forceShowBack?: boolean;
  forceShowClose?: boolean;
} & HeaderProps;

export function NavigationHeader({
  onClose,
  forceShowBack = false,
  forceShowClose = false,
  ...props
}: NavigationHeaderProps) {
  const { closeModal } = useConnection();
  const { canGoBack, goBack, navigateToRoot, showClose } = useNavigation();

  // Check if we're in an iframe
  const isInIframe = window.self !== window.top;

  // Determine which button to show based on navigation state
  const shouldShowBack =
    forceShowBack || (canGoBack && !forceShowClose && !showClose);
  const shouldShowClose =
    isInIframe && (forceShowClose || showClose || !shouldShowBack);

  // Handle back navigation
  const handleBack = useCallback(() => {
    if (canGoBack) {
      goBack();
    }
  }, [canGoBack, goBack]);

  // Handle close navigation
  const handleCloseAction = useCallback(() => {
    if (onClose) {
      onClose();
    } else if (closeModal) {
      closeModal();
    }

    navigateToRoot();
  }, [onClose, closeModal, navigateToRoot]);

  const { initiateCreditsDeposit } = useCreditsContext();
  const { initiateWithdraw, withdrawHidden, withdrawDisabled } =
    useWithdrawContext();

  return (
    <LayoutHeader
      {...props}
      onBack={shouldShowBack ? handleBack : undefined}
      onClose={shouldShowClose ? handleCloseAction : undefined}
      onDeposit={CREDITS_DEPOSIT_ENABLED ? initiateCreditsDeposit : undefined}
      onWithdraw={withdrawHidden ? undefined : initiateWithdraw}
      withdrawDisabled={withdrawDisabled}
      hideSettings
    />
  );
}

export default NavigationHeader;
