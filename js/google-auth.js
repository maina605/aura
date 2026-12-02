/**
 * Google Identity Services sign-up and sign-in for AuraCommerce.
 */
const GoogleAuth = {
  initPromise: null,
  csrfToken: "",

  init() {
    if (!document.getElementById("googleSignupButton")) return Promise.resolve();
    if (!this.initPromise) this.initPromise = this.loadConfigurationAndRender();
    return this.initPromise;
  },

  async loadConfigurationAndRender() {
    const status = document.getElementById("googleSignupStatus");
    try {
      const response = await fetch("backend/auth.php?action=google_config", {
        cache: "no-store",
        credentials: "same-origin"
      });
      const config = await response.json().catch(() => ({}));
      if (!response.ok || !config.success || !config.clientId || !config.csrfToken || !config.nonce) {
        throw new Error(config.error || "Google sign-up is currently unavailable. Please use email and password.");
      }

      this.csrfToken = config.csrfToken;
      await this.loadIdentityServices();
      if (!window.google || !window.google.accounts || !window.google.accounts.id) {
        throw new Error("Google sign-up is currently unavailable. Please use email and password.");
      }

      window.google.accounts.id.initialize({
        client_id: config.clientId,
        nonce: config.nonce,
        callback: responseData => this.handleCredentialResponse(responseData)
      });
      const buttonWidth = Math.min(320, Math.max(200, window.innerWidth - 64));
      window.google.accounts.id.renderButton(
        document.getElementById("googleSignupButton"),
        {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          logo_alignment: "left",
          width: buttonWidth
        }
      );
    } catch (error) {
      const message = error && error.message
        ? error.message
        : "Google sign-up is currently unavailable. Please use email and password.";
      this.setStatus(message, "error");
      console.warn("Google sign-in initialization failed:", message);
    }
  },

  loadIdentityServices() {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load Google sign-in. Please check your connection and try again."));
      document.head.appendChild(script);
    });
  },

  async handleCredentialResponse(responseData) {
    const credential = responseData && responseData.credential;
    if (!credential) {
      this.reportError("Google did not return a sign-in credential. Please try again.");
      return;
    }

    const selectedRole = document.querySelector("input[name='regRole']:checked");
    const role = selectedRole && selectedRole.value === "businessman" ? "businessman" : "customer";
    this.setStatus("Verifying your Google account...", "info");

    try {
      const result = await Storage.authenticateWithGoogle(credential, role, this.csrfToken);
      if (!result.success) {
        this.reportError(result.message || "Google sign-in could not be completed. Please try again.");
        return;
      }

      this.setStatus("");
      window.dispatchEvent(new CustomEvent("aura:google_auth_success", { detail: result }));
    } catch (error) {
      this.reportError(error && error.message
        ? error.message
        : "Google sign-in could not be completed. Please try again.");
    }
  },

  reportError(message) {
    this.setStatus(message, "error");
    window.dispatchEvent(new CustomEvent("aura:google_auth_error", { detail: { message } }));
  },

  setStatus(message, type) {
    const status = document.getElementById("googleSignupStatus");
    if (!status) return;
    status.textContent = message || "";
    status.className = "google-signin-status" + (type === "info" ? " info" : "");
  }
};
