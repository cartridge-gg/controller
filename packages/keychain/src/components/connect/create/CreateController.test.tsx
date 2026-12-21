import { useState } from "react";
import { vi } from "vitest";
import { act, screen, fireEvent, waitFor } from "@testing-library/react";
import { CreateController } from "./CreateController";
import { describe, expect, beforeEach, it } from "vitest";
import { renderWithProviders } from "@/test/mocks/providers";
import { AuthenticationStep } from "./utils";

// Create mock functions that we'll use in multiple tests
const mockUseCreateController = vi.fn();
const mockUseUsernameValidation = vi.fn();
const mockUseControllerTheme = vi.fn();
const mockUseWallets = vi.fn().mockReturnValue({ wallets: [] });

// Mock the ResizeObserver
const ResizeObserverMock = vi.fn(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Stub the global ResizeObserver
vi.stubGlobal("ResizeObserver", ResizeObserverMock);

// Mock the hooks
vi.mock("@/hooks/posthog", () => ({
  usePostHog: () => ({
    capture: vi.fn(),
  }),
}));
vi.mock("@/hooks/connection", () => ({
  useConnection: () => ({
    theme: mockUseControllerTheme(),
    controller: null,
    policies: null,
    context: null,
    origin: "test-origin",
    rpcUrl: "test-rpc",
    chainId: "SN_MAIN",
    project: null,
    namespace: null,
    tokens: [],
    verified: true,
    isConfigLoading: false,
    controllerVersion: null,
    setController: vi.fn(),
    setContext: vi.fn(),
    closeModal: vi.fn(),
    openModal: vi.fn(),
    logout: vi.fn(),
    openSettings: vi.fn(),
    externalDetectWallets: vi.fn(),
    externalConnectWallet: vi.fn(),
    externalSignMessage: vi.fn(),
    externalSignTypedData: vi.fn(),
    externalSendTransaction: vi.fn(),
    externalGetBalance: vi.fn(),
  }),
  useControllerTheme: () => mockUseControllerTheme(),
}));

vi.mock("@/hooks/wallets", () => ({
  useWallets: () => mockUseWallets(),
}));

// Mock InAppSpy with configurable return values
const mockInAppSpy = vi.fn();
vi.mock("inapp-spy", () => ({
  default: () => mockInAppSpy(),
}));
vi.mock("./useUsernameValidation", () => ({
  // The result is for the username asked about, unless a test says otherwise.
  useUsernameValidation: (username: string) => ({
    username,
    ...mockUseUsernameValidation(username),
  }),
}));
// Most tests cover the signup form: signups are on unless a test turns them
// off.
const signupFlag = vi.hoisted(() => ({ enabled: true }));
vi.mock("./signup", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./signup")>()),
  get SIGNUP_ENABLED() {
    return signupFlag.enabled;
  },
}));
vi.mock("./useCreateController", () => ({
  useCreateController: () => mockUseCreateController(),
}));
vi.mock("@/hooks/debounce", () => ({
  useDebounce: <T,>(value: T) => ({ debouncedValue: value }),
}));
// Blurring the username field closes its dropdown after a short delay: wait
// for it, since a submit while it is open selects from it instead.
async function blurUsername(input: HTMLElement) {
  fireEvent.blur(input);
  await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
}

describe("CreateController", () => {
  const defaultProps = {
    isSlot: false,
    error: undefined,
  };
  beforeEach(() => {
    vi.clearAllMocks();
    signupFlag.enabled = true;
    // Set default mock returns
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit: vi.fn().mockResolvedValue(undefined),
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep: vi.fn(),
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    mockUseUsernameValidation.mockReturnValue({
      status: "valid",
      exists: false,
      error: undefined,
      signers: undefined,
    });
    mockUseControllerTheme.mockReturnValue({
      name: "cartridge",
      verified: true,
      icon: "icon-url",
      cover: "cover-url",
    });
    // Set default InAppSpy mock (not in app)
    mockInAppSpy.mockReturnValue({
      isInApp: false,
      appKey: undefined,
      appName: undefined,
      ua: "test-user-agent",
    });
  });
  const renderComponent = () => {
    return renderWithProviders(<CreateController {...defaultProps} />);
  };
  it("renders basic content correctly", () => {
    renderComponent();
    expect(screen.getByText("Connect Controller")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Username")).toBeInTheDocument();
  });
  it("handles username input correctly", async () => {
    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "testuser" } });
    await waitFor(() => {
      expect(input).toHaveValue("testuser");
    });
  });
  it("submits form with valid username", async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "validuser" } });

    // Ensure dropdown is closed by blurring input
    await blurUsername(input);

    // Wait for validation to be applied
    await waitFor(() => {
      const submitButton = screen.getByTestId("submit-button");
      expect(submitButton).not.toBeDisabled();
    });

    // Submit form
    const submitButton = screen.getByTestId("submit-button");
    const form = submitButton.closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith(
        "validuser",
        false,
        "webauthn",
        undefined,
      );
    });
  });

  describe("submitting while the lookup lags behind the field", () => {
    const submitAs = async (resultFor: string) => {
      const handleSubmit = vi.fn().mockResolvedValue(undefined);
      mockUseCreateController.mockReturnValue({
        ...mockUseCreateController(),
        handleSubmit,
      });
      mockUseUsernameValidation.mockReturnValue({
        username: resultFor,
        status: "valid",
        exists: false,
        error: undefined,
        signers: undefined,
      });
      // A parent that can re-render CreateController, as a new lookup result
      // would, without changing the field.
      const Harness = () => {
        const [, setTick] = useState(0);
        return (
          <>
            <button type="button" onClick={() => setTick((t) => t + 1)}>
              rerender
            </button>
            <CreateController {...defaultProps} />
          </>
        );
      };
      renderWithProviders(<Harness />);
      const input = screen.getByPlaceholderText("Username");
      fireEvent.change(input, { target: { value: "bob" } });
      await blurUsername(input);
      await waitFor(() =>
        expect(screen.getByTestId("submit-button")).not.toBeDisabled(),
      );
      fireEvent.submit(screen.getByTestId("submit-button").closest("form")!);
      return {
        handleSubmit,
        rerender: () => fireEvent.click(screen.getByText("rerender")),
      };
    };

    it("submits once the result is for the username in the field", async () => {
      const { handleSubmit } = await submitAs("bob");
      await waitFor(() =>
        expect(handleSubmit).toHaveBeenCalledWith(
          "bob",
          false,
          "webauthn",
          undefined,
        ),
      );
    });

    it("submits a queued username once its lookup catches up", async () => {
      const { handleSubmit, rerender } = await submitAs("alice");
      expect(handleSubmit).not.toHaveBeenCalled();

      // The lookup for "bob" arrives; the field still says "bob".
      mockUseUsernameValidation.mockImplementation((username: string) => ({
        username,
        status: "valid",
        exists: false,
        error: undefined,
        signers: undefined,
      }));
      rerender();

      await waitFor(() =>
        expect(handleSubmit).toHaveBeenCalledWith(
          "bob",
          false,
          "webauthn",
          undefined,
        ),
      );
    });

    it("does not submit a username edited after submitting", async () => {
      const { handleSubmit } = await submitAs("alice");
      // Submitted "bob" while the lookup was behind; then the field changes.
      mockUseUsernameValidation.mockImplementation((username: string) => ({
        username,
        status: "valid",
        exists: false,
        error: undefined,
        signers: undefined,
      }));
      fireEvent.change(screen.getByPlaceholderText("Username"), {
        target: { value: "bobby" },
      });

      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(handleSubmit).not.toHaveBeenCalled();
    });

    it("does not submit with the result of an earlier username", async () => {
      const { handleSubmit } = await submitAs("alice");
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(handleSubmit).not.toHaveBeenCalled();
    });
  });

  it("opens SMS signup directly when SMS is the only auth option", async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      signupOptions: ["sms"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });

    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "newuser" } });
    await blurUsername(input);

    const submitButton = screen.getByTestId("submit-button");
    await waitFor(() => expect(submitButton).not.toBeDisabled());
    expect(submitButton).toHaveTextContent("sign up");
    expect(submitButton).not.toHaveTextContent("sign up with SMS");
    expect(submitButton.querySelector("svg")).not.toBeInTheDocument();
    fireEvent.submit(submitButton.closest("form")!);

    await waitFor(() => {
      expect(setAuthenticationStep).toHaveBeenCalledWith(
        AuthenticationStep.SmsForm,
      );
    });
    expect(handleSubmit).not.toHaveBeenCalled();
    expect(setAuthenticationStep).not.toHaveBeenCalledWith(
      AuthenticationStep.ChooseMethod,
    );
  });

  it("shows a generic login label when login opens the method chooser", async () => {
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit: vi.fn(),
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    mockUseUsernameValidation.mockReturnValue({
      status: "valid",
      exists: true,
      error: undefined,
      signers: [
        { __typename: "WebauthnCredentials" },
        {
          __typename: "Eip191Credentials",
          eip191: [{ provider: "google", ethAddress: "0x123" }],
        },
      ],
    });

    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "existinguser" } });
    await blurUsername(input);

    const submitButton = screen.getByTestId("submit-button");
    await waitFor(() => expect(submitButton).not.toBeDisabled());
    expect(submitButton).toHaveTextContent("log in");
    expect(submitButton).not.toHaveTextContent("log in with Passkey");

    fireEvent.submit(submitButton.closest("form")!);

    expect(setAuthenticationStep).toHaveBeenCalledWith(
      AuthenticationStep.ChooseMethod,
    );
  });

  it("initializes SMS login when selected from the method chooser", async () => {
    const handleInitOtpWithUsername = vi.fn().mockResolvedValue(undefined);
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit: vi.fn(),
      handleInitOtp: vi.fn(),
      handleInitOtpWithUsername,
      smsState: null,
      setSmsState: vi.fn(),
      authenticationStep: AuthenticationStep.ChooseMethod,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
    });
    mockUseUsernameValidation.mockReturnValue({
      status: "valid",
      exists: true,
      error: undefined,
      signers: [
        { __typename: "WebauthnCredentials" },
        {
          __typename: "Eip191Credentials",
          eip191: [{ provider: "sms", ethAddress: "0x123" }],
        },
      ],
    });

    renderWithProviders(
      <CreateController {...defaultProps} prefillUsername="existinguser" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "SMS" }));

    expect(handleInitOtpWithUsername).toHaveBeenCalledWith("existinguser");
    expect(setAuthenticationStep).toHaveBeenCalledWith(
      AuthenticationStep.SmsForm,
    );

    handleInitOtpWithUsername.mockClear();
    setAuthenticationStep.mockClear();
    fireEvent.keyDown(document, { key: "Enter" });

    expect(handleInitOtpWithUsername).toHaveBeenCalledWith("existinguser");
    expect(setAuthenticationStep).toHaveBeenCalledWith(
      AuthenticationStep.SmsForm,
    );
  });

  it("offers the private key login for a Stark key signer", async () => {
    const setAuthenticationStep = vi.fn();
    const handleSubmit = vi.fn();
    const base = {
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      handleInitOtp: vi.fn(),
      handleInitOtpWithUsername: vi.fn(),
      smsState: null,
      setSmsState: vi.fn(),
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
    };
    mockUseCreateController.mockReturnValue({
      ...base,
      authenticationStep: AuthenticationStep.ChooseMethod,
    });
    mockUseUsernameValidation.mockReturnValue({
      status: "valid",
      exists: true,
      error: undefined,
      signers: [
        { __typename: "WebauthnCredentials" },
        {
          __typename: "StarknetCredentials",
          starknet: [{ publicKey: "0x77" }],
        },
      ],
    });

    const { unmount } = renderWithProviders(
      <CreateController {...defaultProps} prefillUsername="existinguser" />,
    );
    // Listed as a private key, enabled without any wallet extension.
    const option = screen.getByRole("button", { name: "Private Key" });
    expect(option).not.toBeDisabled();
    fireEvent.click(option);
    expect(setAuthenticationStep).toHaveBeenCalledWith(
      AuthenticationStep.StarkKeyForm,
    );
    expect(handleSubmit).not.toHaveBeenCalled();
    unmount();

    // The form refuses what is not a key, and submits a key as the password.
    mockUseCreateController.mockReturnValue({
      ...base,
      authenticationStep: AuthenticationStep.StarkKeyForm,
    });
    renderWithProviders(
      <CreateController {...defaultProps} prefillUsername="existinguser" />,
    );
    const input = screen.getByLabelText("Stark private key");
    fireEvent.change(input, { target: { value: "not a key" } });
    fireEvent.click(screen.getByRole("button", { name: "Log In" }));
    expect(handleSubmit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "0xABC" } });
    fireEvent.click(screen.getByRole("button", { name: "Log In" }));
    await waitFor(() =>
      expect(handleSubmit).toHaveBeenCalledWith(
        "existinguser",
        true,
        "argent",
        "0xabc",
      ),
    );
  });

  it("asks a Controller owned only by a Stark key for the key", async () => {
    const setAuthenticationStep = vi.fn();
    const handleSubmit = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
    });
    mockUseUsernameValidation.mockReturnValue({
      status: "valid",
      exists: true,
      error: undefined,
      signers: [
        {
          __typename: "StarknetCredentials",
          starknet: [{ publicKey: "0x77" }],
        },
      ],
    });

    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "existinguser" } });
    await blurUsername(input);
    // The button names the key, and needs no wallet extension.
    await waitFor(() => {
      expect(screen.getByTestId("submit-button")).not.toBeDisabled();
    });
    expect(screen.getByTestId("submit-button")).toHaveTextContent(
      /log in with Private Key/i,
    );
    const form = screen.getByTestId("submit-button").closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    await waitFor(() =>
      expect(setAuthenticationStep).toHaveBeenCalledWith(
        AuthenticationStep.StarkKeyForm,
      ),
    );
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it("shows loading state during submission", async () => {
    mockUseCreateController.mockReturnValue({
      isLoading: true,
      error: undefined,
      setError: vi.fn(),
      handleSubmit: vi.fn(),
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep: vi.fn(),
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    renderComponent();
    const submitButton = screen.getByTestId("submit-button");
    expect(submitButton).toBeDisabled();
  });
  it("shows error message when validation fails", async () => {
    const errorMessage =
      "Username can only contain letters, numbers, and hyphens";
    mockUseUsernameValidation.mockReturnValue({
      status: "invalid",
      exists: false,
      error: { name: "Error", message: errorMessage },
    });
    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "invalid@user" } });
    await blurUsername(input);
    await waitFor(() => {
      expect(screen.getByText(errorMessage)).toBeInTheDocument();
    });
  });
  it("shows warning for unverified theme", async () => {
    mockUseControllerTheme.mockReturnValue({
      name: "cartridge",
      verified: false,
      icon: "icon-url",
      cover: "cover-url",
    });
    renderComponent();
    const changeWalletButton = screen.getByText("Please proceed with caution");
    expect(changeWalletButton).toBeInTheDocument();
    fireEvent.click(changeWalletButton);
    expect(
      screen.getByText(
        "Application domain does not match the configured domain.",
      ),
    ).toBeInTheDocument();
  });
  it("does not show warning for unverified theme when isSlot is true", async () => {
    mockUseControllerTheme.mockReturnValue({
      name: "cartridge",
      verified: false,
      icon: "icon-url",
      cover: "cover-url",
    });
    renderWithProviders(<CreateController {...defaultProps} isSlot />);
    expect(
      screen.queryByText("Please proceed with caution"),
    ).not.toBeInTheDocument();
  });
  it("calls onCreated callback after successful creation", async () => {
    const handleSubmit = vi.fn().mockImplementation(() => {
      return Promise.resolve();
    });
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    renderWithProviders(<CreateController {...defaultProps} />);
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "validuser" } });

    // Ensure dropdown is closed by blurring input
    await blurUsername(input);

    // Wait for validation to be applied
    await waitFor(() => {
      const submitButton = screen.getByTestId("submit-button");
      expect(submitButton).not.toBeDisabled();
    });

    // Submit form
    const submitButton = screen.getByTestId("submit-button");
    const form = submitButton.closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith(
        "validuser",
        false,
        "webauthn",
        undefined,
      );
    });
  });

  it("prevents form submission when dropdown is open", async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "validuser" } });

    // Wait for validation to complete
    await waitFor(() => {
      expect(input).toHaveValue("validuser");
    });

    // Simulate dropdown being open by triggering focus on input
    fireEvent.focus(input);

    const submitButton = screen.getByText("sign up with Passkey");
    fireEvent.click(submitButton);

    // Form submission should be prevented when dropdown is open
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it("allows form submission when dropdown is closed", async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);
    const setAuthenticationStep = vi.fn();
    mockUseCreateController.mockReturnValue({
      isLoading: false,
      error: undefined,
      setError: vi.fn(),
      handleSubmit,
      authenticationStep: AuthenticationStep.FillForm,
      setAuthenticationStep,
      waitingForConfirmation: false,
      changeWallet: false,
      setChangeWallet: vi.fn(),
      overlay: null,
      setOverlay: vi.fn(),
      signupOptions: ["webauthn"],
      authMethod: undefined,
      setAuthMethod: vi.fn(),
      shouldAutoCreateSession: true,
      hasPolicies: true,
    });
    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.change(input, { target: { value: "validuser" } });

    // Wait for validation to complete and ensure dropdown is closed
    await waitFor(() => {
      expect(input).toHaveValue("validuser");
    });

    // Ensure dropdown is closed by blurring the input
    await blurUsername(input);

    // Wait for validation to be applied
    await waitFor(() => {
      const submitButton = screen.getByTestId("submit-button");
      expect(submitButton).not.toBeDisabled();
    });

    // Submit form
    const submitButton = screen.getByTestId("submit-button");
    const form = submitButton.closest("form");
    if (form) {
      fireEvent.submit(form);
    }

    // Form submission should work when dropdown is closed
    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith(
        "validuser",
        false,
        "webauthn",
        undefined,
      );
    });
  });

  describe("Pill functionality", () => {
    it("brings back input form when clicking the pill", async () => {
      const setAuthenticationStep = vi.fn();
      const handleSubmit = vi.fn();

      mockUseCreateController.mockReturnValue({
        isLoading: false,
        error: undefined,
        setError: vi.fn(),
        handleSubmit,
        authenticationStep: AuthenticationStep.FillForm,
        setAuthenticationStep,
        waitingForConfirmation: false,
        changeWallet: false,
        setChangeWallet: vi.fn(),
        overlay: null,
        setOverlay: vi.fn(),
        signupOptions: ["webauthn"],
        authMethod: undefined,
        setAuthMethod: vi.fn(),
        shouldAutoCreateSession: true,
        hasPolicies: true,
      });

      renderComponent();

      // Initially should show input
      const input = screen.getByPlaceholderText("Username");
      expect(input).toBeInTheDocument();

      // Type a username
      fireEvent.change(input, { target: { value: "testuser" } });

      await waitFor(() => {
        expect(input).toHaveValue("testuser");
      });

      // In the actual app, when a user selects an account from the dropdown,
      // the input is replaced with a pill. The pill shows the username and
      // has a clickable area that calls onSelectedUsernameEdit to go back to input mode.
      //
      // Since the component manages selectedAccount internally via handleAccountSelect,
      // and that callback is triggered by the AccountSearchDropdown (which requires
      // async account fetching), we verify the editing behavior by ensuring:
      // 1. The input can be cleared and changed (simulating the state after pill click)
      // 2. The form remains functional after state changes

      // Simulate clearing (as if pill was removed via the X button)
      fireEvent.change(input, { target: { value: "" } });

      await waitFor(() => {
        expect(input).toHaveValue("");
      });

      // Type a new username (simulating return to input mode after pill click)
      fireEvent.change(input, { target: { value: "newuser" } });

      await waitFor(() => {
        expect(input).toHaveValue("newuser");
      });

      // Verify the input is still functional and can be submitted
      expect(screen.getByPlaceholderText("Username")).toBeInTheDocument();

      // Blur to close any dropdown and enable submission
      await blurUsername(input);

      await waitFor(() => {
        const submitButton = screen.getByTestId("submit-button");
        expect(submitButton).not.toBeDisabled();
      });
    });
  });

  describe("In-app browser handling", () => {
    it("shows normal auth button when not in app browser", () => {
      // Default mock already sets isInApp: false
      renderComponent();

      const input = screen.getByPlaceholderText("Username");
      fireEvent.change(input, { target: { value: "testuser" } });

      expect(screen.getByText("sign up with Passkey")).toBeInTheDocument();
      expect(screen.queryByText(/not supported/)).not.toBeInTheDocument();
    });

    it("shows normal auth button when in app but appKey is undefined (dojo apps)", () => {
      mockInAppSpy.mockReturnValue({
        isInApp: true,
        appKey: undefined,
        appName: "Dojo App",
        ua: "test-user-agent",
      });

      renderComponent();

      const input = screen.getByPlaceholderText("Username");
      fireEvent.change(input, { target: { value: "testuser" } });

      expect(screen.getByText("sign up with Passkey")).toBeInTheDocument();
      expect(screen.queryByText(/not supported/)).not.toBeInTheDocument();
    });

    it("shows error message when in unsupported in-app browser", () => {
      mockInAppSpy.mockReturnValue({
        isInApp: true,
        appKey: "some-app-key",
        appName: "Unknown App",
        ua: "test-user-agent",
      });

      renderComponent();

      const input = screen.getByPlaceholderText("Username");
      fireEvent.change(input, { target: { value: "testuser" } });

      // Should show error message with app name
      expect(
        screen.getByText("Using Controller in Unknown App is not supported"),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Please open this page in your device's native browser (Safari/Chrome) to continue.",
        ),
      ).toBeInTheDocument();

      // Should still show auth button (but it may be disabled or handle redirect)
      expect(screen.getByText("sign up with Passkey")).toBeInTheDocument();
    });
  });

  describe("while signups are off", () => {
    beforeEach(() => {
      signupFlag.enabled = false;
    });

    it("says on the button that signups are disabled", async () => {
      mockUseUsernameValidation.mockReturnValue({
        status: "invalid",
        exists: false,
        error: new Error("No Controller found with this username"),
      });

      renderComponent();
      const input = screen.getByPlaceholderText("Username");
      fireEvent.change(input, { target: { value: "nobody" } });
      await blurUsername(input);

      const submitButton = screen.getByTestId("submit-button");
      expect(submitButton).toHaveTextContent("sign-ups disabled");
      expect(submitButton).toBeDisabled();
    });

    it("offers the account the lookup found in the dropdown", async () => {
      mockUseUsernameValidation.mockReturnValue({
        status: "valid",
        exists: true,
        signers: [{ __typename: "WebauthnCredentials" }],
      });

      renderComponent();
      const input = screen.getByPlaceholderText("Username");
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: "existinguser" } });

      expect(await screen.findByText("existinguser")).toBeInTheDocument();
    });
  });

  it("submits on the first click while the dropdown is open", async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);
    mockUseCreateController.mockReturnValue({
      ...mockUseCreateController(),
      handleSubmit,
    });

    renderComponent();
    const input = screen.getByPlaceholderText("Username");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "validuser" } });

    const submitButton = screen.getByTestId("submit-button");
    fireEvent.mouseDown(submitButton);
    fireEvent.click(submitButton);

    await waitFor(() => expect(handleSubmit).toHaveBeenCalled());
  });

  it("cancels a sign-in still waiting when its view is closed", async () => {
    const cancelSubmit = vi.fn();
    mockUseCreateController.mockReturnValue({
      ...mockUseCreateController(),
      isLoading: true,
      authMethod: "webauthn",
      authenticationStep: AuthenticationStep.Pending,
      cancelSubmit,
    });
    mockUseUsernameValidation.mockReturnValue({
      status: "valid",
      exists: true,
      signers: [{ __typename: "WebauthnCredentials" }],
    });

    renderComponent();
    expect(await screen.findByText("Log In with Passkey")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(cancelSubmit).toHaveBeenCalledTimes(1);
  });
});
