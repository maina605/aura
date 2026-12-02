/**
 * AuraCommerce - Main Application Controller
 * Handles application lifecycle, routing, modals, toasts, and UI transitions
 */

const App = {
  currentView: "store", // "store" or "merchant"

  init() {
    // Initialize components
    Storage.init();
    Auth.init();
    Store.init();
    Cart.init();
    Merchant.init();

    this.bindGlobalEvents();
    this.checkSecretUrlAccess();
    if (Storage.getCurrentUser()) {
      if (!this.isMerchantDashboardRoute()) this.switchView("store");
    } else if (
      !this.isMerchantDashboardRoute() &&
      (window.location.hash || "").toLowerCase() !== "#businessman-register"
    ) {
      this.switchView("store");
    }
    window.addEventListener("hashchange", () => this.checkSecretUrlAccess());
    console.log("AuraCommerce Application initialized successfully.");
  },

  requireCustomerEntry(initialTab = "register") {
    if (Storage.getCurrentUser()) return;

    this.currentView = "store";
    const storeView = document.getElementById("storefrontView");
    const merchantView = document.getElementById("merchantDashboardView");
    if (storeView) storeView.style.display = "none";
    if (merchantView) merchantView.style.display = "none";
    this.openAuthModal(initialTab);
  },

  async handlePrivateBusinessmanRegister(e) {
    if (e && e.preventDefault) e.preventDefault();

    const name = (document.getElementById("bmRegName").value || "").trim();
    const storeName = (document.getElementById("bmRegStoreName").value || "").trim();
    const email = (document.getElementById("bmRegEmail").value || "").trim();
    const password = document.getElementById("bmRegPassword").value;
    const alertBox = document.getElementById("privateBmRegAlert");
    const submitBtn = document.getElementById("btnSubmitBmReg");
    const origHtml = submitBtn ? submitBtn.innerHTML : "";

    // Validation
    const nameParts = name.split(/\s+/).filter(Boolean);
    if (nameParts.length < 2) {
      if (alertBox) {
        alertBox.textContent = "Two names required! Please enter your first and last name.";
        alertBox.className = "alert-box alert-error";
        alertBox.style.display = "block";
      }
      this.showToast("Two names required for store owner registration.", "error");
      return;
    }

    if (!Storage.isPasswordStrong(password)) {
      if (alertBox) {
        alertBox.textContent = "Password must have at least 8 characters, an uppercase letter, a lowercase letter, and a number.";
        alertBox.className = "alert-box alert-error";
        alertBox.style.display = "block";
      }
      this.showToast("Password is weak! Min 8 chars with Upper, Lower & Number required.", "error");
      return;
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-2"></i> Registering Owner...`;
      }

      const result = await Storage.registerUser({
        name,
        email,
        password,
        role: "businessman",
        storeName: storeName || `${name}'s Haute Goods`
      });

      if (!result.success) {
        if (alertBox) {
          alertBox.textContent = result.message || "Registration error.";
          alertBox.className = "alert-box alert-error";
          alertBox.style.display = "block";
        }
        this.showToast(result.message || "Registration failed.", "error");
        return;
      }

      // Authenticate session and update UI
      Auth.updateUserInterface();

      this.closeModal("privateBusinessmanModal");
      this.businessmanLoginAndAddProduct();
      this.showToast(`🎉 Businessman account created! Add your first product to the store.`, "success");
    } catch (err) {
      this.showToast("Registration request failed. Please try again.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origHtml;
      }
    }
  },

  activatePrivateBusinessmanPortal() {
    const user = Storage.getCurrentUser();
    if (user && user.role === "businessman") {
      this.switchView("merchant");
      this.showToast(`✨ Welcome back, ${user.name}! Merchant Dashboard opened.`, "success");
      return;
    }

    this.closeModal("authModal", true);
    this.openModal("privateBusinessmanModal");
    const nameInput = document.getElementById("bmRegName");
    if (nameInput) setTimeout(() => nameInput.focus(), 100);
  },

  checkSecretUrlAccess() {
    const hash = (window.location.hash || "").toLowerCase();
    const params = new URLSearchParams(window.location.search);

    if (hash === "#businessman-register") {
      this.activatePrivateBusinessmanPortal();
      return;
    }

    // Direct route to Add Product modal
    if (
      hash === "#add-product" ||
      hash === "#new-product" ||
      params.get("action") === "add-product"
    ) {
      const user = Storage.getCurrentUser();
      if (!user) {
        this.switchView("store");
        this.showToast("🔒 Access Denied: Please register and log in before adding products.", "warning");
        this.openAuthModal("login");
        if (window.location.hash) history.replaceState(null, null, " ");
        return;
      }
      if (user.role !== "businessman") {
        this.switchView("store");
        this.showToast("👑 Adding products is restricted to registered Businessman accounts.", "warning");
        if (window.location.hash) history.replaceState(null, null, " ");
        return;
      }
      this.openAddProductDirectly();
      return;
    }

    // Help & Platform Guide route
    if (hash === "#help" || hash === "#support" || params.get("page") === "help") {
      this.openHelpModal();
      return;
    }

    // Merchant / businessman dashboard route
    if (this.isMerchantDashboardRoute()) {
      const user = Storage.getCurrentUser();
      if (!user) {
        this.switchView("store", true);
        this.showToast("🔒 Access Denied: You cannot access the Dashboard before registering and logging in!", "warning");
        this.openAuthModal("login");
        return;
      }
      if (user.role !== "businessman") {
        this.switchView("store");
        this.showToast("👑 Merchant Dashboard requires a registered Businessman account.", "warning");
        if (window.location.hash) history.replaceState(null, null, " ");
        return;
      }
      this.switchView("merchant");
      return;
    }
  },

  isMerchantDashboardRoute() {
    const hash = (window.location.hash || "").toLowerCase();
    const params = new URLSearchParams(window.location.search);

    return [
      "#merchant",
      "#dashboard",
      "#secret-merchant",
      "#admin",
      "#businessman",
      "#owner",
      "#secret",
      "#executive"
    ].includes(hash) ||
      params.get("admin") === "1" ||
      params.get("merchant") === "1" ||
      params.get("owner") === "1" ||
      params.get("secret") === "merchant" ||
      params.get("portal") === "merchant";
  },

  openHelpModal() {
    this.openModal("authModal");
    Auth.showAuthTab("help");
  },

  async businessmanLoginAndAddProduct() {
    const user = Storage.getCurrentUser();

    if (!user) {
      this.showToast("Sign in from Customer Sign In with your Businessman account.", "info");
      this.openAuthModal("login");
      return;
    }

    if (user.role !== "businessman") {
      if (Storage.getCurrentUser()) Storage.logout();
      Auth.updateUserInterface();
      this.switchView("store");
      this.showToast("👑 Merchant Dashboard and Add Product require a Businessman account.", "warning");
      return;
    }

    this.closeAllModals();
    Auth.updateUserInterface();
    this.switchView("merchant");

    const navAddBtn = document.getElementById("navAddProductBtn");
    if (navAddBtn) {
      navAddBtn.style.display = "inline-flex";
      navAddBtn.classList.add("visible");
    }

    setTimeout(() => {
      Merchant.openAddProductModal();
      this.showToast(`💎 Welcome back, ${user.name}! Add Product page loaded.`, "success");
    }, 120);
  },

  openAddProductDirectly() {
    this.businessmanLoginAndAddProduct();
  },

  bindGlobalEvents() {
    // Escape key closes open modals and drawers
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        this.closeAllModals();
        Cart.closeDrawer();
        this.closeMobileNav();
      }

      // Quick search shortcut with '/'
      if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
        e.preventDefault();
        const searchInput = document.getElementById("storeSearchInput");
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }

    });

    // Close modal on backdrop click
    document.querySelectorAll(".modal-backdrop").forEach(modal => {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) {
          this.closeModal(modal.id);
        }
      });
    });
  },

  toggleDashboardView() {
    const user = Storage.getCurrentUser();
    if (!user) {
      this.switchView("store");
      this.showToast("🔒 Access Denied: You cannot access the Dashboard before registering and logging in!", "warning");
      this.openAuthModal("login");
      return;
    }

    if (user.role !== "businessman") {
      this.switchView("store");
      this.showToast("👑 Merchant Dashboard is reserved for registered Businessman accounts.", "warning");
      return;
    }

    if (this.currentView === "merchant") {
      this.switchView("store");
    } else {
      this.switchView("merchant");
    }
  },

  switchView(viewName, preserveDashboardRoute = false) {
    const user = Storage.getCurrentUser();
    const isBusinessman = user && user.role === "businessman";
    const storeView = document.getElementById("storefrontView");
    const merchantView = document.getElementById("merchantDashboardView");

    // Strict Security Guard for Dashboard
    if (viewName === "merchant") {
      if (!user) {
        this.currentView = "store";
        const storeView = document.getElementById("storefrontView");
        const merchantView = document.getElementById("merchantDashboardView");
        if (storeView) storeView.style.display = "none";
        if (merchantView) merchantView.style.display = "none";
        this.showToast("🔒 Access Denied: You cannot access the Dashboard before registering and logging in!", "warning");
        this.openAuthModal("login");
        if (window.location.hash) history.replaceState(null, null, " ");
        return;
      }

      if (!isBusinessman) {
        this.currentView = "store";
        const storeView = document.getElementById("storefrontView");
        const merchantView = document.getElementById("merchantDashboardView");
        if (storeView) storeView.style.display = "block";
        if (merchantView) merchantView.style.display = "none";
        this.showToast("👑 Access Denied: The Executive Dashboard is reserved for registered Businessman accounts.", "warning");
        if (window.location.hash) history.replaceState(null, null, " ");
        return;
      }
    }

    this.currentView = viewName;
    document.body.classList.toggle("merchant-dashboard-active", viewName === "merchant");
    const navSwitchBtn = document.getElementById("merchantPortalNavBtn");
    const navAddProductBtn = document.getElementById("navAddProductBtn");
    const storefrontMerchantBar = document.getElementById("storefrontMerchantBar");

    if (viewName === "merchant") {
      if (storeView) storeView.style.display = "none";
      if (merchantView) merchantView.style.display = "block";
      if (window.location.hash.toLowerCase() !== "#dashboard") {
        history.replaceState(null, "", `${window.location.pathname}${window.location.search}#dashboard`);
      }
      if (navSwitchBtn) {
        navSwitchBtn.style.display = "inline-flex";
        navSwitchBtn.classList.add("visible");
        navSwitchBtn.innerHTML = `<i class="fa-solid fa-store text-gold me-1"></i> <span>View Customer Store</span>`;
      }
      if (navAddProductBtn) {
        navAddProductBtn.style.display = isBusinessman ? "inline-flex" : "none";
        if (isBusinessman) navAddProductBtn.classList.add("visible");
        else navAddProductBtn.classList.remove("visible");
      }
      if (storefrontMerchantBar) storefrontMerchantBar.style.display = "none";
      Merchant.renderDashboardStats();
      Merchant.renderProductsTable();
      Merchant.renderOrdersTable();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      if (storeView) storeView.style.display = "block";
      if (merchantView) merchantView.style.display = "none";
      if (!preserveDashboardRoute && this.isMerchantDashboardRoute()) {
        const params = new URLSearchParams(window.location.search);
        ["admin", "merchant", "owner", "secret", "portal"].forEach(param => params.delete(param));
        const query = params.toString();
        history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
      }
      if (navSwitchBtn) {
        if (isBusinessman) {
          navSwitchBtn.style.display = "inline-flex";
          navSwitchBtn.classList.add("visible");
          navSwitchBtn.innerHTML = `<i class="fa-solid fa-gauge-high text-gold me-1"></i> <span>Merchant Dashboard</span>`;
        } else {
          navSwitchBtn.style.display = "none";
          navSwitchBtn.classList.remove("visible");
        }
      }
      if (navAddProductBtn) {
        if (isBusinessman) {
          navAddProductBtn.style.display = "inline-flex";
          navAddProductBtn.classList.add("visible");
        } else {
          navAddProductBtn.style.display = "none";
          navAddProductBtn.classList.remove("visible");
        }
      }
      if (storefrontMerchantBar) {
        storefrontMerchantBar.style.display = isBusinessman ? "flex" : "none";
        const storeNameEl = document.getElementById("storefrontMerchantStoreName");
        if (storeNameEl && isBusinessman) {
          storeNameEl.textContent = user.storeName || `${user.name}'s Luxury Goods`;
        }
      }
      Store.renderProducts();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add("active");
      document.body.style.overflow = "hidden";
    }
  },

  closeModal(modalId, allowGuest = false) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove("active");
      const anyActive = document.querySelector(".modal-backdrop.active");
      if (!anyActive) {
        document.body.style.overflow = "";
      }
      if (modalId === "privateBusinessmanModal" && !Storage.getCurrentUser()) {
        this.requireCustomerEntry("register");
      }
    }
  },

  closeAllModals() {
    document.querySelectorAll(".modal-backdrop").forEach(modal => modal.classList.remove("active"));
    document.body.style.overflow = "";
  },

  openAuthModal(initialTab = "login") {
    Auth.showAuthTab(initialTab);
    this.openModal("authModal");
  },

  showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast-item toast-${type}`;

    let icon = "fa-circle-info";
    if (type === "success") icon = "fa-circle-check";
    if (type === "error") icon = "fa-triangle-exclamation";
    if (type === "warning") icon = "fa-triangle-exclamation";

    toast.innerHTML = `
      <i class="fa-solid ${icon} toast-icon"></i>
      <div class="toast-content">${message}</div>
      <button class="toast-close" onclick="this.parentElement.remove()">&times;</button>
    `;

    container.appendChild(toast);

    // Auto remove after 4.5 seconds
    setTimeout(() => {
      toast.classList.add("fade-out");
      setTimeout(() => toast.remove(), 400);
    }, 4500);
  },

  async sendContactMessage(form, event) {
    event.preventDefault();
    const formData = new FormData(form);
    const submitButton = form.querySelector('button[type="submit"]');
    const originalButtonHtml = submitButton ? submitButton.innerHTML : "";
    const payload = {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      subject: String(formData.get("subject") || "").trim(),
      message: String(formData.get("message") || "").trim()
    };

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Sending...';
    }

    try {
      const response = await fetch("backend/messages.php?action=submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || "We could not send your message. Please try again.");
      }

      form.reset();
      this.showToast(result.message, "success");
    } catch (error) {
      console.error("Customer message submission failed:", error);
      this.showToast(error.message || "We could not send your message. Please try again.", "error");
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.innerHTML = originalButtonHtml;
      }
    }

    return false;
  },

  openCustomerOrdersModal() {
    const user = Storage.getCurrentUser();
    const orders = Storage.getOrders();
    const modal = document.getElementById("customerOrdersModal");
    const container = document.getElementById("customerOrdersList");
    if (!modal || !container) return;

    // Filter orders if user logged in
    const userOrders = user 
      ? orders.filter(o => o.customerEmail.toLowerCase() === user.email.toLowerCase())
      : orders;

    if (userOrders.length === 0) {
      container.innerHTML = `
        <div class="empty-state text-center py-4">
          <i class="fa-solid fa-bag-shopping empty-icon"></i>
          <h4>No orders recorded yet</h4>
          <p>Place an order to see your delivery progress and invoices here.</p>
        </div>
      `;
    } else {
      container.innerHTML = userOrders.map(order => `
        <div class="user-order-card">
          <div class="user-order-header">
            <div>
              <span class="user-order-id">${order.id}</span>
              <span class="user-order-date">${new Date(order.date).toLocaleDateString()}</span>
            </div>
            <span class="badge badge-status-${order.status.toLowerCase()}">${order.status}</span>
          </div>
          <div class="user-order-items">
            ${order.items.map(item => `
              <div class="user-order-item-line">
                <img src="${item.image}" alt="${item.title}">
                <div class="item-name">${item.quantity}x ${item.title}</div>
                <div class="item-price">${Storage.formatPrice(item.price * item.quantity)}</div>
              </div>
            `).join("")}
          </div>
          <div class="user-order-footer">
            <span>Tracking: <code>${order.trackingNumber}</code></span>
            <strong>Total: ${Storage.formatPrice(order.totalAmount)}</strong>
          </div>
        </div>
      `).join("");
    }

    this.openModal("customerOrdersModal");
  },

  toggleMobileNav() {
    const mobileMenu = document.getElementById("mobileNavMenu");
    if (mobileMenu) {
      mobileMenu.classList.toggle("open");
    }
  },

  closeMobileNav() {
    const mobileMenu = document.getElementById("mobileNavMenu");
    if (mobileMenu) {
      mobileMenu.classList.remove("open");
    }
  }
};

// Start application when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
