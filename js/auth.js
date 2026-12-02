/**
 * AuraCommerce - Authentication & Password Recovery Controller
 * Handles registration, login, session, and email password recovery
 */

const Auth = {
  activeResetEmail: null,
  activeResetToken: null,

  init() {
    this.bindEvents();
    this.setupCircleElectricAuth();
    this.updateUserInterface();
    this.loadRememberedEmail();
    GoogleAuth.init();
  },

  bindEvents() {
    // Listen for storage auth changes
    window.addEventListener("aura:auth_changed", () => {
      this.updateUserInterface();
    });
    window.addEventListener("aura:google_auth_success", (event) => {
      this.handleGoogleAuthSuccess(event.detail);
    });
    window.addEventListener("aura:google_auth_error", (event) => {
      App.showToast(event.detail.message, "error");
    });

    // Registration form submission
    const registerForm = document.getElementById("registerForm");
    if (registerForm) {
      registerForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleRegister();
      });
    }

    // Login form submission
    const loginForm = document.getElementById("loginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleLogin();
      });
    }

    // Forgot password request form submission
    const forgotForm = document.getElementById("forgotPasswordForm");
    if (forgotForm) {
      forgotForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleForgotPasswordRequest();
      });
    }

    // Reset password confirm form submission
    const resetForm = document.getElementById("resetPasswordForm");
    if (resetForm) {
      resetForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handlePasswordResetSubmit();
      });
    }

    // Role switcher in registration
    const roleRadios = document.querySelectorAll("input[name='regRole']");
    roleRadios.forEach(radio => {
      radio.addEventListener("change", (e) => {
        const storeField = document.getElementById("regStoreNameGroup");
        if (storeField) {
          storeField.style.display = e.target.value === "businessman" ? "block" : "none";
        }
      });
    });

    // Real-time password criteria: Auto-show on focus/input, auto-hide on empty blur
    const regPasswordInput = document.getElementById("regPassword");
    if (regPasswordInput) {
      regPasswordInput.addEventListener("focus", () => {
        const reqBox = document.getElementById("regPassReqBox");
        if (reqBox) reqBox.style.display = "block";
      });
      regPasswordInput.addEventListener("input", (e) => {
        const reqBox = document.getElementById("regPassReqBox");
        if (reqBox) reqBox.style.display = "block";
        this.evaluatePasswordRules(e.target.value, "req");
      });
      regPasswordInput.addEventListener("blur", (e) => {
        const reqBox = document.getElementById("regPassReqBox");
        if (reqBox && e.target.value.length === 0) {
          reqBox.style.display = "none";
        }
      });
    }

    const resetPassInput = document.getElementById("resetNewPassword");
    if (resetPassInput) {
      resetPassInput.addEventListener("focus", () => {
        const reqBox = document.getElementById("resetPassReqBox");
        if (reqBox) reqBox.style.display = "block";
      });
      resetPassInput.addEventListener("input", (e) => {
        const reqBox = document.getElementById("resetPassReqBox");
        if (reqBox) reqBox.style.display = "block";
        this.evaluatePasswordRules(e.target.value, "resetReq");
      });
      resetPassInput.addEventListener("blur", (e) => {
        const reqBox = document.getElementById("resetPassReqBox");
        if (reqBox && e.target.value.length === 0) {
          reqBox.style.display = "none";
        }
      });
    }
  },

  updateUserInterface() {
    const user = Storage.getCurrentUser();
    const guestNav = document.getElementById("navGuestActions");
    const userNav = document.getElementById("navUserActions");
    const merchantToggleBtn = document.getElementById("merchantPortalNavBtn");
    const navAddProductBtn = document.getElementById("navAddProductBtn");

    if (user) {
      if (guestNav) guestNav.style.display = "none";
      if (userNav) {
        userNav.style.display = "flex";
        const nameEl = document.getElementById("navUserName");
        const roleEl = document.getElementById("navUserRole");

        if (nameEl) nameEl.textContent = user.name;
        if (roleEl) {
          roleEl.textContent = user.role === "businessman" ? "Store Owner" : "Client";
          roleEl.className = user.role === "businessman" ? "role-badge merchant" : "role-badge customer";
        }
      }

      if (user.role === "businessman") {
        if (merchantToggleBtn) {
          merchantToggleBtn.style.display = "inline-flex";
          merchantToggleBtn.classList.add("visible");
        }
        if (navAddProductBtn) {
          navAddProductBtn.style.display = "inline-flex";
          navAddProductBtn.classList.add("visible");
        }
      } else {
        if (merchantToggleBtn) {
          merchantToggleBtn.style.display = "none";
          merchantToggleBtn.classList.remove("visible");
        }
        if (navAddProductBtn) {
          navAddProductBtn.style.display = "none";
          navAddProductBtn.classList.remove("visible");
        }
      }
    } else {
      if (guestNav) guestNav.style.display = "flex";
      if (userNav) userNav.style.display = "none";
      if (merchantToggleBtn) {
        merchantToggleBtn.style.display = "none";
        merchantToggleBtn.classList.remove("visible");
      }
      if (navAddProductBtn) {
        navAddProductBtn.style.display = "none";
        navAddProductBtn.classList.remove("visible");
      }
    }
  },

  async handleRegister() {
    const name = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;
    const confirmPassword = document.getElementById("regConfirmPassword").value;
    const roleInput = document.querySelector("input[name='regRole']:checked") || document.querySelector("input[name='regRole']");
    const role = roleInput ? roleInput.value : "customer";
    const storeName = document.getElementById("regStoreName") ? document.getElementById("regStoreName").value.trim() : "";

    const alertBox = document.getElementById("regAlert");
    const submitBtn = document.querySelector("#registerForm button[type='submit']");
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : "";

    if (!name || !email || !password) {
      this.showAlert(alertBox, "Please fill in all required fields.", "error");
      return;
    }

    // Two names required check (First and Last name)
    const nameParts = name.trim().split(/\s+/).filter(Boolean);
    if (nameParts.length < 2) {
      const twoNamesMessage = "TWO NAMES REQUIRED! Please enter both your first and last name (e.g. Alexander Vance).";
      this.showAlert(alertBox, twoNamesMessage, "error");
      App.showToast("TWO NAMES REQUIRED! Please enter at least two names.", "error");
      const nameInput = document.getElementById("regName");
      if (nameInput) {
        nameInput.focus();
        nameInput.classList.add("input-error-shake");
        setTimeout(() => nameInput.classList.remove("input-error-shake"), 500);
      }
      return;
    }

    // Weak password evaluation and strict blocking - Echo NOT CREATED
    const validation = this.evaluatePasswordRules(password, "req");
    if (!validation.isValid) {
      const reqBox = document.getElementById("regPassReqBox");
      if (reqBox) {
        reqBox.classList.remove("has-weak-error");
        void reqBox.offsetWidth; // Trigger reflow for re-animation
        reqBox.classList.add("has-weak-error");
      }

      const notCreatedMessage = `❌ NOT CREATED: Password is weak! Your account was NOT created. Please provide: ${validation.missing.join(", ")}.`;
      
      this.showAlert(alertBox, notCreatedMessage, "error");
      App.showToast("NOT CREATED: Password is weak! Account creation blocked.", "error");
      console.warn("ACCOUNT NOT CREATED: Password is weak.");

      const pwdInput = document.getElementById("regPassword");
      if (pwdInput) {
        pwdInput.focus();
        pwdInput.classList.add("input-error-shake");
        setTimeout(() => pwdInput.classList.remove("input-error-shake"), 500);
      }
      return;
    }

    if (password !== confirmPassword) {
      this.showAlert(alertBox, "NOT CREATED: Passwords do not match.", "error");
      App.showToast("NOT CREATED: Passwords do not match.", "error");
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-2"></i> <span>Saving to Database...</span>`;
      }

      const result = await Storage.registerUser({ name, email, password, role, storeName });
      if (!result.success) {
        this.showAlert(alertBox, result.message, "error");
        return;
      }

      App.showToast(`Welcome to AuraCommerce, ${name}! Your account is active.`, "success");
      App.closeModal("authModal");

      // Update UI for the new session
      this.updateUserInterface();

      if (role === "businessman") {
        App.switchView("merchant");
        Merchant.showBusinessmanWelcome(result.user || { name, storeName });
        App.showToast("💎 Businessman account registered! The 'Add Product' button is now unlocked.", "success");
        setTimeout(() => {
          Merchant.openAddProductModal();
        }, 400);
      } else {
        App.switchView("store");
      }
    } catch (err) {
      this.showAlert(alertBox, "Registration failed. Please try again.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  },

  async handleLogin() {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const alertBox = document.getElementById("loginAlert");
    const rememberCheckbox = document.getElementById("loginRememberMe");
    const submitBtn = document.querySelector("#loginForm button[type='submit']");
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : "";

    if (!email || !password) {
      this.showAlert(alertBox, "Please enter both email and password.", "error");
      return;
    }

    if (!rememberCheckbox || !rememberCheckbox.checked) {
      this.showAlert(alertBox, "Please tick Remember me before signing in.", "error");
      const container = document.querySelector(".remember-me-container");
      if (container) {
        container.classList.add("input-error-shake");
        setTimeout(() => container.classList.remove("input-error-shake"), 500);
      }
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-2"></i> <span>Verifying Credentials...</span>`;
      }

      const result = await Storage.loginUser(email, password);
      if (!result.success) {
        this.showAlert(alertBox, result.message, "error");
        return;
      }

      if (rememberCheckbox && rememberCheckbox.checked) {
        localStorage.setItem("aura_remember_me_email", email);
      } else {
        localStorage.removeItem("aura_remember_me_email");
      }

      App.showToast(`Welcome back, ${result.user.name}!`, "success");
      App.closeModal("authModal");

      // Update UI for the logged-in session
      this.updateUserInterface();

      if (result.user.role === "businessman") {
        const openedFromDashboardLink = App.isMerchantDashboardRoute();
        App.switchView("merchant");
        if (!openedFromDashboardLink) {
          setTimeout(() => {
            Merchant.openAddProductModal();
          }, 300);
        }
      } else {
        App.switchView("store");
      }
    } catch (err) {
      this.showAlert(alertBox, "Login request error. Please verify network.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  },

  loadRememberedEmail() {
    try {
      const savedEmail = localStorage.getItem("aura_remember_me_email");
      const emailInput = document.getElementById("loginEmail") || document.getElementById("lEmail");
      const rememberCheckbox = document.getElementById("loginRememberMe");
      if (savedEmail && emailInput) {
        emailInput.value = savedEmail;
      }
      if (rememberCheckbox) {
        rememberCheckbox.checked = Boolean(savedEmail);
      }
    } catch (e) {
      console.warn("Could not retrieve remembered email:", e);
    }
  },

  fillDemoLogin(role) {
    const emailInput = document.getElementById("loginEmail") || document.getElementById("lEmail");
    const passwordInput = document.getElementById("loginPassword") || document.getElementById("lPass");
    const alertBox = document.getElementById("loginAlert");
    const hint = document.getElementById("lHint");
    if (alertBox) alertBox.style.display = "none";

    if (role === "businessman") {
      if (emailInput) emailInput.value = "businessman@aura.com";
      if (passwordInput) passwordInput.value = "admin123";
      if (hint) { hint.textContent = "Businessman demo loaded"; hint.className = "hint ok"; }
      App.showToast("Businessman demo loaded.", "info");
    } else {
      if (emailInput) emailInput.value = "customer@aura.com";
      if (passwordInput) passwordInput.value = "customer123";
      if (hint) { hint.textContent = "Customer demo loaded"; hint.className = "hint ok"; }
      App.showToast("Customer demo loaded: customer@aura.com", "info");
    }
  },

  continueWithGoogle() {
    GoogleAuth.init();
  },

  handleGoogleAuthSuccess(result) {
    const user = result && result.user;
    if (!user) {
      App.showToast("Google sign-in returned an invalid account.", "error");
      return;
    }

    App.closeModal("authModal");
    this.updateUserInterface();
    App.showToast(`Welcome to AuraCommerce, ${user.name}!`, "success");

    if (user.role === "businessman") {
      App.switchView("merchant");
      if (result.created) {
        Merchant.showBusinessmanWelcome(user);
        setTimeout(() => Merchant.openAddProductModal(), 400);
      }
    } else {
      App.switchView("store");
    }
  },

  /* ---------------- FORGOT PASSWORD & EMAIL RECOVERY ---------------- */
  async handleForgotPasswordRequest() {
    const email = document.getElementById("forgotEmail").value.trim();
    const alertBox = document.getElementById("forgotAlert");
    const submitBtn = document.querySelector("#forgotPasswordForm button[type='submit']");
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : "";

    if (!email) {
      this.showAlert(alertBox, "Please provide your registered email address.", "error");
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-2"></i> <span>Locating Account...</span>`;
      }

      const result = await Storage.createPasswordResetRequest(email);
      if (!result.success) {
        this.showAlert(alertBox, result.message, "error");
        return;
      }

      this.activeResetEmail = result.resetRecord.email;
      this.activeResetToken = result.resetRecord.token;

      // Display simulated Email Client inbox notification
      this.showSimulatedEmailInbox(result.resetRecord);

      // Switch auth view to "Enter Verification Code & New Password"
      this.showAuthTab("reset-confirm");
      const emailDisplay = document.getElementById("resetTargetEmailDisplay");
      if (emailDisplay) emailDisplay.textContent = result.resetRecord.email;

      App.showToast("Recovery email delivered! Check your simulated inbox preview.", "success");
    } catch (e) {
      this.showAlert(alertBox, "Failed to initiate password recovery. Please try again.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  },

  showSimulatedEmailInbox(record) {
    const emailModal = document.getElementById("simulatedEmailModal");
    if (!emailModal) return;

    const toEl = document.getElementById("simEmailTo");
    const dateEl = document.getElementById("simEmailDate");
    const codeEl = document.getElementById("simEmailCode");
    const linkBtn = document.getElementById("simEmailActionBtn");

    if (toEl) toEl.textContent = `${record.userName} <${record.email}>`;
    if (dateEl) dateEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (codeEl) codeEl.textContent = record.code;

    if (linkBtn) {
      linkBtn.onclick = () => {
        // Automatically prefill code in reset form and focus
        const codeInput = document.getElementById("resetVerificationCode");
        if (codeInput) codeInput.value = record.code;
        App.closeModal("simulatedEmailModal");
        App.openModal("authModal");
        this.showAuthTab("reset-confirm");
        App.showToast("Recovery code verified from email link!", "success");
      };
    }

    App.openModal("simulatedEmailModal");
  },

  async handlePasswordResetSubmit() {
    const code = document.getElementById("resetVerificationCode").value.trim();
    const newPassword = document.getElementById("resetNewPassword").value;
    const confirmPassword = document.getElementById("resetConfirmNewPassword").value;
    const alertBox = document.getElementById("resetAlert");
    const submitBtn = document.querySelector("#resetPasswordForm button[type='submit']");
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : "";

    if (!code) {
      this.showAlert(alertBox, "Please enter the 6-digit recovery code from your email.", "error");
      return;
    }

    // Weak password check for password reset
    const validation = this.evaluatePasswordRules(newPassword, "resetReq");
    if (!validation.isValid) {
      const reqBox = document.getElementById("resetPassReqBox");
      if (reqBox) {
        reqBox.classList.remove("has-weak-error");
        void reqBox.offsetWidth;
        reqBox.classList.add("has-weak-error");
      }

      this.showAlert(
        alertBox, 
        `⚠️ Weak Password! Your new password is too weak. Please add: ${validation.missing.join(", ")}.`, 
        "error"
      );
      App.showToast("New password is too weak.", "error");
      document.getElementById("resetNewPassword").focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      this.showAlert(alertBox, "Passwords do not match.", "error");
      return;
    }

    // Verify code first
    const verifyResult = Storage.verifyResetCode(this.activeResetEmail, code);
    if (!verifyResult.success) {
      this.showAlert(alertBox, verifyResult.message, "error");
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-2"></i> <span>Updating Password...</span>`;
      }

      // Consume token and set new password in live database
      const result = await Storage.consumeResetToken(this.activeResetEmail, verifyResult.token, newPassword, code);
      if (!result.success) {
        this.showAlert(alertBox, result.message, "error");
        return;
      }

      App.showToast("Success! Password recovered. Please log in with your new password.", "success");
      
      // Switch to login tab and prefill email
      this.showAuthTab("login");
      const loginEmailInput = document.getElementById("loginEmail");
      if (loginEmailInput) loginEmailInput.value = this.activeResetEmail;
      const loginPassInput = document.getElementById("loginPassword");
      if (loginPassInput) {
        loginPassInput.value = "";
        loginPassInput.focus();
      }
    } catch (e) {
      this.showAlert(alertBox, "Password reset request failed. Please try again.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  },

  copyRecoveryCode() {
    const codeEl = document.getElementById("simEmailCode");
    if (codeEl) {
      navigator.clipboard.writeText(codeEl.textContent.trim()).then(() => {
        App.showToast("Recovery code copied to clipboard!", "success");
      });
    }
  },

  showAuthTab(tabName) {
    if (tabName === "register" || tabName === "reg") {
      this.go("reg");
    } else if (tabName === "forgot" || tabName === "rst") {
      this.go("rst");
    } else {
      this.go("login");
    }

    const tabs = ["login", "register", "forgot", "reset-confirm", "help"];
    tabs.forEach(t => {
      const container = document.getElementById(`authView-${t}`);
      const btn = document.getElementById(`tabBtn-${t}`);
      if (container) container.style.display = (t === tabName) ? "block" : "none";
      if (btn) {
        if (t === tabName) btn.classList.add("active");
        else btn.classList.remove("active");
      }
    });

    // Clear alert boxes & hints
    ["loginAlert", "regAlert", "forgotAlert", "resetAlert"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    });
    ["lHint", "rHint", "pHint"].forEach(id => {
      const el = document.getElementById(id);
      if (el && id === "rHint") {
        el.textContent = "Use 8+ chars, upper & lower case, number, symbol";
        el.className = "hint";
      } else if (el) {
        el.textContent = "";
        el.className = "hint";
      }
    });
  },

  showAlert(el, message, type = "error") {
    if (!el) return;
    el.textContent = message;
    el.className = `alert-box alert-${type}`;
    el.style.display = "block";
  },

  evaluatePasswordRules(password, prefix = "req") {
    const rules = {
      length: password.length >= 8,
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
      number: /[0-9]/.test(password),
      special: /[^A-Za-z0-9]/.test(password)
    };

    // Update criteria UI elements
    this.updateReqItem(`${prefix}Length`, rules.length);
    this.updateReqItem(`${prefix}Uppercase`, rules.uppercase);
    if (document.getElementById(`${prefix}Lowercase`)) {
      this.updateReqItem(`${prefix}Lowercase`, rules.lowercase);
    }
    this.updateReqItem(`${prefix}Number`, rules.number);
    this.updateReqItem(`${prefix}Special`, rules.special);

    // Calculate score
    const metCount = Object.values(rules).filter(Boolean).length;
    const score = metCount * 20;

    const bar = document.getElementById(prefix === "req" ? "passStrengthBar" : "resetStrengthBar");
    const badge = document.getElementById(prefix === "req" ? "passStrengthBadge" : "resetStrengthBadge");
    const reqBox = document.getElementById(prefix === "req" ? "regPassReqBox" : "resetPassReqBox");

    if (reqBox && password.length > 0) {
      reqBox.classList.remove("has-weak-error");
    }

    if (bar && badge) {
      bar.style.width = `${score}%`;

      if (password.length === 0) {
        bar.style.width = "0%";
        badge.className = "req-badge req-badge-weak";
        badge.textContent = "Too Weak";
      } else if (score <= 40 || !rules.length) {
        bar.style.backgroundColor = "#ef4444";
        badge.className = "req-badge req-badge-weak";
        badge.textContent = "Too Weak";
      } else if (score < 80) {
        bar.style.backgroundColor = "#f59e0b";
        badge.className = "req-badge req-badge-fair";
        badge.textContent = "Fair / Moderate";
      } else {
        bar.style.backgroundColor = "#10b981";
        badge.className = "req-badge req-badge-strong";
        badge.textContent = "Strong & Secure";
      }
    }

    const missing = [];
    if (!rules.length) missing.push("at least 8 characters");
    if (!rules.uppercase) missing.push("an uppercase letter (A-Z)");
    if (!rules.lowercase) missing.push("a lowercase letter (a-z)");
    if (!rules.number) missing.push("at least one number (0-9)");
    if (!rules.special) missing.push("a special symbol (!@#$%^&*)");

    // Standard for valid registration: min 8 chars, uppercase, lowercase, and number
    const isValid = rules.length && rules.uppercase && rules.lowercase && rules.number;

    return {
      isValid,
      score,
      rules,
      missing
    };
  },

  updateReqItem(id, isMet) {
    const el = document.getElementById(id);
    if (!el) return;
    const icon = el.querySelector("i");
    if (isMet) {
      el.className = "req-item met";
      if (icon) icon.className = "fa-solid fa-circle-check";
    } else {
      el.className = "req-item unmet";
      if (icon) icon.className = "fa-solid fa-circle-xmark";
    }
  },

  updatePasswordStrength(val) {
    this.evaluatePasswordRules(val, "req");
  },

  togglePasswordVisibility(inputId, buttonEl) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const icon = buttonEl ? buttonEl.querySelector("i") : null;

    if (input.type === "password") {
      input.type = "text";
      if (icon) {
        icon.classList.remove("fa-eye");
        icon.classList.add("fa-eye-slash");
      }
      if (buttonEl) buttonEl.title = "Hide Password";
    } else {
      input.type = "password";
      if (icon) {
        icon.classList.remove("fa-eye-slash");
        icon.classList.add("fa-eye");
      }
      if (buttonEl) buttonEl.title = "Show Password";
    }
  },

  /* ==========================================================================
     Circle Electric Customer Authentication Controller
     ========================================================================== */
  go(v) {
    const flip = document.getElementById("flip");
    if (!flip) return;
    flip.className = "flip" + (v === "reg" ? " reg" : v === "rst" ? " rst" : "");
  },

  setupCircleElectricAuth() {
    // 3D Flip navigation clicks
    document.querySelectorAll("[data-go]").forEach(a => {
      a.onclick = (e) => {
        e.preventDefault();
        this.go(a.dataset.go);
      };
    });

    // Circle Login Form submission
    const fLogin = document.getElementById("fLogin");
    if (fLogin) {
      fLogin.onsubmit = (e) => {
        e.preventDefault();
        this.handleCircleLogin();
      };
    }

    // Circle Registration Form submission
    const fReg = document.getElementById("fReg");
    if (fReg) {
      fReg.onsubmit = (e) => {
        e.preventDefault();
        this.handleCircleRegister();
      };
    }

    // Circle Password Reset Form submission
    const fRst = document.getElementById("fRst");
    if (fRst) {
      fRst.onsubmit = (e) => {
        e.preventDefault();
        this.handleCircleReset();
      };
    }

    // Real-time password strength meter on rPass
    const rPass = document.getElementById("rPass");
    if (rPass) {
      rPass.addEventListener("input", (e) => {
        const val = e.target.value;
        const score = this.calculatePasswordScore(val);
        const bar = document.getElementById("mBar");
        const hint = document.getElementById("rHint");
        if (!bar || !hint) return;

        if (!val) {
          bar.style.width = "0%";
          hint.textContent = "Use 8+ chars, upper & lower case, number, symbol";
          hint.className = "hint";
          return;
        }

        let lvl = null;
        if (score <= 2) {
          lvl = ["Weak", 33, "var(--ce-bad)", "err"];
        } else if (score <= 3) {
          lvl = ["Medium", 66, "var(--ce-mid)", ""];
        } else {
          lvl = ["Strong", 100, "var(--ce-good)", "ok"];
        }

        bar.style.width = lvl[1] + "%";
        bar.style.background = lvl[2];
        hint.textContent = "Password strength: " + lvl[0];
        hint.className = "hint " + lvl[3];
      });
    }

  },

  calculatePasswordScore(p) {
    if (!p) return 0;
    let s = 0;
    if (p.length >= 8) s++;
    if (p.length >= 12) s++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return Math.min(s, 5);
  },

  async handleCircleLogin() {
    const emailInput = document.getElementById("lEmail") || document.getElementById("loginEmail");
    const passInput = document.getElementById("lPass") || document.getElementById("loginPassword");
    const rememberCheckbox = document.getElementById("loginRememberMe");
    const hint = document.getElementById("lHint");
    const btn = document.getElementById("lSubmitBtn");
    const origHtml = btn ? btn.innerHTML : "";

    const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
    const password = passInput ? passInput.value : "";
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!emailRe.test(email)) {
      if (hint) { hint.textContent = "Enter a valid email address"; hint.className = "hint err"; }
      return;
    }
    if (!password) {
      if (hint) { hint.textContent = "Enter your password"; hint.className = "hint err"; }
      return;
    }
    if (!rememberCheckbox || !rememberCheckbox.checked) {
      if (hint) { hint.textContent = "Please tick Remember me before signing in"; hint.className = "hint err"; }
      const container = document.querySelector(".remember-me-container");
      if (container) {
        container.classList.add("input-error-shake");
        setTimeout(() => container.classList.remove("input-error-shake"), 500);
      }
      return;
    }

    try {
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Verifying...</span>`;
      }

      const result = await Storage.loginUser(email, password);
      if (!result.success) {
        if (hint) { hint.textContent = result.message || "Incorrect email or password"; hint.className = "hint err"; }
        return;
      }

      if (rememberCheckbox && rememberCheckbox.checked) {
        localStorage.setItem("aura_remember_me_email", email);
      } else {
        localStorage.removeItem("aura_remember_me_email");
      }
      if (hint) { hint.textContent = "Welcome back, " + result.user.name.split(" ")[0] + "!"; hint.className = "hint ok"; }
      App.showToast("Welcome back, " + result.user.name + "!", "success");

      this.updateUserInterface();

      setTimeout(() => {
        App.closeModal("authModal");
        if (result.user.role === "businessman") {
          const openedFromDashboardLink = App.isMerchantDashboardRoute();
          App.switchView("merchant");
          if (!openedFromDashboardLink) {
            setTimeout(() => {
              Merchant.openAddProductModal();
            }, 300);
          }
        } else {
          App.switchView("store");
        }
        Cart.completePendingGuestAdd();
      }, 700);
    } catch (err) {
      if (hint) { hint.textContent = "Login connection error"; hint.className = "hint err"; }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    }
  },

  async handleCircleRegister() {
    const nameInput = document.getElementById("rName");
    const emailInput = document.getElementById("rEmail");
    const phoneInput = document.getElementById("rPhone");
    const passInput = document.getElementById("rPass");
    const confInput = document.getElementById("rConf");
    const hint = document.getElementById("rHint");
    const btn = document.getElementById("rSubmitBtn");
    const origHtml = btn ? btn.innerHTML : "";

    const name = nameInput ? nameInput.value.trim() : "";
    const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
    const phone = phoneInput ? phoneInput.value.trim() : "";
    const password = passInput ? passInput.value : "";
    const confirm = confInput ? confInput.value : "";
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const nameParts = name.split(/\s+/).filter(Boolean);
    if (nameParts.length < 2) {
      if (hint) { hint.textContent = "Please enter your full name (first & last)"; hint.className = "hint err"; }
      return;
    }
    if (!emailRe.test(email)) {
      if (hint) { hint.textContent = "Enter a valid email address"; hint.className = "hint err"; }
      return;
    }
    if (!phone) {
      if (hint) { hint.textContent = "Enter your phone number"; hint.className = "hint err"; }
      return;
    }
    if (this.calculatePasswordScore(password) <= 2) {
      if (hint) { hint.textContent = "Password is too weak (8+ chars, upper, lower, number)"; hint.className = "hint err"; }
      return;
    }
    if (password !== confirm) {
      if (hint) { hint.textContent = "Passwords do not match"; hint.className = "hint err"; }
      return;
    }

    try {
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Creating...</span>`;
      }

      const result = await Storage.registerUser({
        name,
        email,
        phone,
        password,
        role: "customer"
      });

      if (!result.success) {
        if (hint) { hint.textContent = result.message || "Registration failed"; hint.className = "hint err"; }
        return;
      }

      if (hint) { hint.textContent = "Account created successfully!"; hint.className = "hint ok"; }
      App.showToast("Welcome to AuraCommerce, " + name + "! Account active.", "success");

      this.updateUserInterface();

      setTimeout(() => {
        App.closeModal("authModal");
        App.switchView("store");
        Cart.completePendingGuestAdd();
      }, 700);
    } catch (err) {
      if (hint) { hint.textContent = "Registration failed. Please try again."; hint.className = "hint err"; }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    }
  },

  async handleCircleReset() {
    const emailInput = document.getElementById("pEmail");
    const hint = document.getElementById("pHint");
    const btn = document.getElementById("pSubmitBtn");
    const origHtml = btn ? btn.innerHTML : "";

    const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!emailRe.test(email)) {
      if (hint) { hint.textContent = "Enter a valid email address"; hint.className = "hint err"; }
      return;
    }

    try {
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Dispatching via Gmail...</span>`;
      }

      const result = await Storage.createPasswordResetRequest(email);
      if (!result.success) {
        if (hint) { hint.textContent = result.message || "Email not registered"; hint.className = "hint err"; }
        return;
      }

      this.activeResetEmail = result.resetRecord.email;
      this.activeResetToken = result.resetRecord.token;

      const codeInput = document.getElementById("rstCodeInput");
      if (result.resetRecord && result.resetRecord.emailDispatched) {
        if (codeInput) codeInput.value = "";
        if (hint) {
          hint.textContent = `✓ 6-digit recovery code dispatched to ${email} via Gmail! Check your inbox.`;
          hint.className = "hint ok";
        }
        App.showToast(`Recovery code dispatched to ${email} via Gmail!`, "success");
      } else if (result.resetRecord && result.resetRecord.code) {
        if (codeInput) codeInput.value = result.resetRecord.code;
        if (hint) {
          hint.textContent = `Code ${result.resetRecord.code} ready below. (Google Apps Script requires 'Who has access: Anyone' to deliver to inbox)`;
          hint.className = "hint ok";
        }
        App.showToast(`Recovery code ready: ${result.resetRecord.code}`, "info");
      }

      this.toggleCircleCodeEntry(true);
    } catch (err) {
      if (hint) { hint.textContent = "Recovery request error"; hint.className = "hint err"; }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    }
  },

  toggleCircleCodeEntry(force) {
    const sec = document.getElementById("rstCodeSection");
    const pBtn = document.getElementById("pSubmitBtn");
    if (!sec) return;
    const shouldShow = force !== undefined ? force : !sec.classList.contains("active");
    sec.classList.toggle("active", shouldShow);
    if (pBtn) pBtn.style.display = shouldShow ? "none" : "flex";
  },

  async handleCircleResetCodeSubmit() {
    const codeInput = document.getElementById("rstCodeInput");
    const passInput = document.getElementById("rstNewPassInput");
    const hint = document.getElementById("pHint");

    const code = codeInput ? codeInput.value.trim() : "";
    const newPassword = passInput ? passInput.value : "";

    if (!code || code.length !== 6) {
      if (hint) { hint.textContent = "Enter the 6-digit recovery code"; hint.className = "hint err"; }
      return;
    }
    if (this.calculatePasswordScore(newPassword) <= 2) {
      if (hint) { hint.textContent = "New password must be strong (8+ chars, upper, lower, number)"; hint.className = "hint err"; }
      return;
    }

    const email = this.activeResetEmail || (document.getElementById("pEmail") ? document.getElementById("pEmail").value.trim() : "");
    const verifyResult = Storage.verifyResetCode(email, code);
    const token = verifyResult.success ? verifyResult.token : code;

    const result = await Storage.consumeResetToken(email, token, newPassword, code);
    if (!result.success) {
      if (hint) { hint.textContent = result.message || "Failed to update password in database"; hint.className = "hint err"; }
      return;
    }

    if (hint) { hint.textContent = "Password updated! Please sign in."; hint.className = "hint ok"; }
    App.showToast("Password updated successfully! Please sign in.", "success");

    setTimeout(() => {
      this.go("login");
      const lEmail = document.getElementById("lEmail");
      if (lEmail) lEmail.value = email;
      const lPass = document.getElementById("lPass");
      if (lPass) { lPass.value = ""; lPass.focus(); }
    }, 1200);
  },

  logout() {
    if (!window.confirm("Do you want to log out?")) return;

    Storage.logout();
    this.updateUserInterface();
    App.showToast("You have been signed out safely.", "info");
    App.switchView("store");
  }
};
