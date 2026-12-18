import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SonnerToaster } from "@cartridge/controller-ui";
import { App } from "@/components/app";
import { Provider } from "@/components/provider";
import { NavigationProvider } from "@/context/navigation";
import { BrowserRouter } from "react-router-dom";
import Controller from "./utils/controller";
import { installWebauthnAbort } from "./utils/webauthn-abort";

import "./index.css";

function isPopupAuthRoute(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const url = new URL(window.location.href);
  return url.pathname === "/auth";
}

// Controller type is already declared in vite-env.d.ts
async function bootstrap() {
  installWebauthnAbort();

  if (isPopupAuthRoute()) {
    window.controller = undefined;
  } else {
    window.controller = await Controller.fromStore();
  }

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BrowserRouter>
        <NavigationProvider>
          <Provider>
            <App />
          </Provider>
        </NavigationProvider>
        <SonnerToaster position="bottom-right" />
      </BrowserRouter>
    </StrictMode>,
  );
}

void bootstrap();
