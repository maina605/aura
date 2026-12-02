/**
 * AuraCommerce - Storage & State Management
 * Persistent reactive store backed by localStorage
 */

const Storage = {
  KEYS: {
    PRODUCTS: "aura_products_ksh_v1",
    USERS: "aura_users_v1",
    CURRENT_USER: "aura_session_user_v1",
    CART: "aura_cart_v1",
    ORDERS: "aura_orders_ksh_v1",
    WISHLIST: "aura_wishlist_v1",
    RESET_TOKENS: "aura_reset_tokens_v1",
    CURRENCY: "aura_currency_ksh_v1"
  },

  // Initialize storage with defaults if not present
  init() {
    if (!localStorage.getItem(this.KEYS.PRODUCTS)) {
      localStorage.setItem(this.KEYS.PRODUCTS, JSON.stringify(INITIAL_DATA.products));
    }
    if (!localStorage.getItem(this.KEYS.USERS)) {
      localStorage.setItem(this.KEYS.USERS, JSON.stringify(INITIAL_DATA.users));
    }
    if (!localStorage.getItem(this.KEYS.ORDERS)) {
      localStorage.setItem(this.KEYS.ORDERS, JSON.stringify(INITIAL_DATA.orders));
    }
    if (!localStorage.getItem(this.KEYS.CART)) {
      localStorage.setItem(this.KEYS.CART, JSON.stringify([]));
    }
    if (!localStorage.getItem(this.KEYS.WISHLIST)) {
      localStorage.setItem(this.KEYS.WISHLIST, JSON.stringify([]));
    }
    if (!localStorage.getItem(this.KEYS.RESET_TOKENS)) {
      localStorage.setItem(this.KEYS.RESET_TOKENS, JSON.stringify([]));
    }
    localStorage.setItem(this.KEYS.CURRENCY, "KSH");
    this.syncFromBackend();
  },

  // Asynchronous API synchronization with PHP MySQL Backend
  async syncFromBackend() {
    try {
      // 1. Fetch live products from MySQL
      const prodRes = await fetch("backend/products.php", { cache: "no-store" });
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        if (prodData.success && Array.isArray(prodData.products)) {
          localStorage.setItem(this.KEYS.PRODUCTS, JSON.stringify(prodData.products));
          this.emit("aura:products_changed", { products: prodData.products });
        }
      }

      // 2. Fetch live orders from MySQL
      const orderRes = await fetch("backend/orders.php", { cache: "no-store" });
      if (orderRes.ok) {
        const orderData = await orderRes.json();
        if (orderData.success && Array.isArray(orderData.orders)) {
          localStorage.setItem(this.KEYS.ORDERS, JSON.stringify(orderData.orders));
          this.emit("aura:orders_changed", { orders: orderData.orders });
        }
      }

      // 3. Fetch live users from MySQL
      const userRes = await fetch("backend/auth.php?action=users", { cache: "no-store" });
      if (userRes.ok) {
        const userData = await userRes.json();
        if (userData.success && Array.isArray(userData.users)) {
          localStorage.setItem(this.KEYS.USERS, JSON.stringify(userData.users));
          this.emit("aura:users_synced", { users: userData.users });
        }
      }
    } catch (e) {
      // Graceful offline fallback
      console.log("AuraCommerce: Local storage engine active (Backend API offline or file protocol)");
    }
  },

  // Event dispatcher
  emit(eventName, detail = {}) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  },

  /* ---------------- PRODUCTS ---------------- */
  getProducts() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.PRODUCTS)) || [];
    } catch (e) {
      return INITIAL_DATA.products;
    }
  },

  getProductById(id) {
    return this.getProducts().find(p => p.id === id);
  },

  async saveProduct(product) {
    const products = this.getProducts();
    const index = products.findIndex(p => p.id === product.id);
    let targetProduct = null;

    if (index >= 0) {
      targetProduct = { ...products[index], ...product, updatedAt: new Date().toISOString() };
      products[index] = targetProduct;
    } else {
      targetProduct = {
        id: product.id || ("prod-" + Date.now()),
        rating: 5.0,
        reviewsCount: 1,
        status: "active",
        createdAt: new Date().toISOString(),
        ...product
      };
      products.unshift(targetProduct);
    }

    localStorage.setItem(this.KEYS.PRODUCTS, JSON.stringify(products));
    this.emit("aura:products_changed", { products });

    // Sync to PHP MySQL backend via POST (compatible with InfinityFree and all hosts)
    try {
      const res = await fetch("backend/products.php?action=save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetProduct)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.success) {
        console.log("✅ Product successfully recorded in live MySQL database:", targetProduct.id);
        return { success: true, product: targetProduct, source: "database" };
      } else {
        console.warn("⚠️ MySQL product save returned error:", res.status, data);
        return { success: false, message: (data && data.error) ? data.error : "Failed to record in database", product: targetProduct };
      }
    } catch (e) {
      console.warn("Backend products API offline or network error, saved to local store:", e);
      return { success: true, product: targetProduct, source: "local" };
    }
  },

  async deleteProduct(id) {
    let products = this.getProducts();
    products = products.filter(p => p.id !== id);
    localStorage.setItem(this.KEYS.PRODUCTS, JSON.stringify(products));
    this.emit("aura:products_changed", { products });

    // Delete in live MySQL backend via POST ?action=delete (safe for free hosting)
    try {
      const res = await fetch("backend/products.php?action=delete&id=" + encodeURIComponent(id), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        console.log("✅ Product removed from live MySQL database:", id);
      }
    } catch (e) {
      console.warn("Backend delete sync offline or network error:", e);
    }

    return true;
  },

  async toggleProductStatus(id) {
    const products = this.getProducts();
    const product = products.find(p => p.id === id);
    if (product) {
      product.status = product.status === "active" ? "paused" : "active";
      localStorage.setItem(this.KEYS.PRODUCTS, JSON.stringify(products));
      this.emit("aura:products_changed", { products });

      // Status toggle in live MySQL backend via POST ?action=toggle_status
      try {
        const res = await fetch("backend/products.php?action=toggle_status&id=" + encodeURIComponent(id), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: product.status })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          console.log(`✅ Product ${id} status toggled in live MySQL database to ${product.status}`);
        }
      } catch (e) {
        console.warn("Backend status toggle offline or network error:", e);
      }

      return product.status;
    }
    return null;
  },

  getUsers() {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.KEYS.USERS));
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      return (INITIAL_DATA && INITIAL_DATA.users) ? [...INITIAL_DATA.users] : [];
    } catch (e) {
      return (INITIAL_DATA && INITIAL_DATA.users) ? [...INITIAL_DATA.users] : [];
    }
  },

  findUserByEmail(email) {
    if (!email) return null;
    const users = this.getUsers();
    return users.find(u => u.email.trim().toLowerCase() === email.trim().toLowerCase());
  },

  isPasswordStrong(password) {
    if (!password || password.length < 8) return false;
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    return hasUpper && hasLower && hasNumber;
  },

  async registerUser({ name, email, phone = "", password, role = "customer", storeName = "" }) {
    // Two names required safeguard
    const nameParts = (name || "").trim().split(/\s+/).filter(Boolean);
    if (nameParts.length < 2) {
      return {
        success: false,
        message: "TWO NAMES REQUIRED! Please enter both your first and last name (e.g. Alexander Vance)."
      };
    }

    // Strict safeguard: echo NOT CREATED if password is weak
    if (!this.isPasswordStrong(password)) {
      return { 
        success: false, 
        message: "NOT CREATED: Password is weak! Your account was NOT created. Password must have at least 8 characters, an uppercase letter, a lowercase letter, and a number." 
      };
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const resolvedStoreName = storeName || (role === "businessman" ? `${cleanName}'s Boutique` : "");

    // 1. First, register with live MySQL backend (InfinityFree)
    try {
      const res = await fetch("backend/auth.php?action=register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: phone,
          password: password,
          role: role,
          storeName: resolvedStoreName
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.success && data.user) {
        const user = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          phone: phone,
          role: data.user.role,
          storeName: data.user.storeName || resolvedStoreName,
          avatar: data.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=D4AF37&color=090A0F&bold=true`,
          joinedAt: data.user.joinedAt || new Date().toISOString().split("T")[0]
        };

        const users = this.getUsers();
        const existingIdx = users.findIndex(u => (u.email || "").toLowerCase() === cleanEmail);
        if (existingIdx !== -1) {
          users[existingIdx] = { ...user, password };
        } else {
          users.push({ ...user, password });
        }
        localStorage.setItem(this.KEYS.USERS, JSON.stringify(users));

        this.setCurrentUser(user);
        return { success: true, user, message: "Account successfully created in live database!" };
      } else if (!res.ok && data && data.error) {
        return { success: false, message: data.error };
      }
    } catch (e) {
      console.warn("Backend registration API unreachable, creating in local fallback:", e);
    }

    // 2. Offline / Local fallback
    const users = this.getUsers();
    if (users.some(u => (u.email || "").toLowerCase() === cleanEmail)) {
      return { success: false, message: "An account with this email already exists." };
    }

    const newUser = {
      id: "user-" + Date.now(),
      name: cleanName,
      email: cleanEmail,
      phone: phone,
      password: password,
      role: role,
      storeName: resolvedStoreName,
      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=D4AF37&color=090A0F&bold=true`,
      joinedAt: new Date().toISOString().split("T")[0]
    };

    users.push(newUser);
    localStorage.setItem(this.KEYS.USERS, JSON.stringify(users));
    this.setCurrentUser(newUser);

    return { success: true, user: newUser };
  },

  async loginUser(email, password) {
    const cleanEmail = (email || "").trim().toLowerCase();

    // 1. Direct authentication with live MySQL Database (InfinityFree / Live Host)
    try {
      const res = await fetch("backend/auth.php?action=login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password: password })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.success && data.user) {
        const user = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          role: data.user.role,
          storeName: data.user.storeName || (data.user.role === "businessman" ? `${data.user.name}'s Boutique` : ""),
          avatar: data.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(data.user.name)}&background=D4AF37&color=090A0F&bold=true`,
          joinedAt: data.user.joinedAt || new Date().toISOString().split("T")[0]
        };

        // Cache user in localStorage for offline availability & speedy session restore
        const users = this.getUsers();
        const existingIdx = users.findIndex(u => (u.email || "").toLowerCase() === cleanEmail);
        if (existingIdx !== -1) {
          users[existingIdx] = { ...users[existingIdx], ...user, password };
        } else {
          users.push({ ...user, password });
        }
        localStorage.setItem(this.KEYS.USERS, JSON.stringify(users));

        this.setCurrentUser(user);
        return { success: true, user, source: "live_database" };
      } else if (!res.ok) {
        // Backend actively returned an error response
        const localUser = this.findUserByEmail(cleanEmail);
        if (localUser && (cleanEmail === "businessman@aura.com" || cleanEmail === "customer@aura.com") && localUser.password === password) {
          this.setCurrentUser(localUser);
          return { success: true, user: localUser, source: "demo" };
        }
        const backendError = (data && data.error) ? data.error : ("Server response: " + res.status + " " + res.statusText);
        return { success: false, message: backendError };
      }
    } catch (e) {
      console.warn("Backend auth offline or network error, checking local store:", e);
      const localUser = this.findUserByEmail(cleanEmail);
      if (localUser && (cleanEmail === "businessman@aura.com" || cleanEmail === "customer@aura.com") && localUser.password === password) {
        this.setCurrentUser(localUser);
        return { success: true, user: localUser, source: "demo" };
      }
      return { 
        success: false, 
        message: "Network or server connection issue. Please ensure you access the site via http://auraecommerce.site.je (use HTTP)."
      };
    }

    return { success: false, message: "Unexpected authentication error." };
  },

  async authenticateWithGoogle(credential, role, csrfToken) {
    const response = await fetch("backend/auth.php?action=google", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential, role, csrfToken })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success || !data.user) {
      return {
        success: false,
        message: data.error || "Google sign-in could not be completed. Please try again."
      };
    }

    const user = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      phone: data.user.phone || "",
      role: data.user.role,
      storeName: data.user.storeName || "",
      avatar: data.user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(data.user.name)}&background=D4AF37&color=090A0F&bold=true`,
      joinedAt: data.user.joinedAt || new Date().toISOString().split("T")[0]
    };

    const users = this.getUsers();
    const existingIndex = users.findIndex(item => (item.email || "").toLowerCase() === user.email.toLowerCase());
    if (existingIndex >= 0) {
      users[existingIndex] = { ...users[existingIndex], ...user };
    } else {
      users.push(user);
    }
    localStorage.setItem(this.KEYS.USERS, JSON.stringify(users));
    this.setCurrentUser(user);
    return { success: true, user, created: Boolean(data.created) };
  },

  getCurrentUser() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.CURRENT_USER)) || null;
    } catch (e) {
      return null;
    }
  },

  setCurrentUser(user) {
    if (user) {
      // Don't expose password in session if possible
      const safeUser = { ...user };
      delete safeUser.password;
      localStorage.setItem(this.KEYS.CURRENT_USER, JSON.stringify(safeUser));
    } else {
      localStorage.removeItem(this.KEYS.CURRENT_USER);
    }
    this.emit("aura:auth_changed", { user });
  },

  logout() {
    this.setCurrentUser(null);
    fetch("backend/auth.php?action=logout", { method: "POST" })
      .then(response => {
        if (!response.ok) throw new Error(`Logout failed with status ${response.status}`);
      })
      .catch(error => console.warn("Could not end the server login session:", error));
  },

  updateUserPassword(email, newPassword) {
    const users = this.getUsers();
    const cleanEmail = email.trim().toLowerCase();
    const userIndex = users.findIndex(u => u.email.toLowerCase() === cleanEmail);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }

    users[userIndex].password = newPassword;
    localStorage.setItem(this.KEYS.USERS, JSON.stringify(users));

    // Update session if it's the current user
    const currentUser = this.getCurrentUser();
    if (currentUser && currentUser.email.toLowerCase() === cleanEmail) {
      currentUser.updatedAt = new Date().toISOString();
      this.setCurrentUser(currentUser);
    }

    return { success: true, message: "Password updated successfully!" };
  },

  /* ---------------- GOOGLE APPS SCRIPT GMAIL DISPATCHER ---------------- */
  DEFAULT_GAS_URL: "",

  getGasEmailUrl() {
    return localStorage.getItem("aura_gas_email_url") || this.DEFAULT_GAS_URL;
  },

  setGasEmailUrl(url) {
    if (url && typeof url === "string" && url.trim()) {
      localStorage.setItem("aura_gas_email_url", url.trim());
      return true;
    } else {
      localStorage.removeItem("aura_gas_email_url");
      return false;
    }
  },

  promptConfigureGasUrl() {
    const current = this.getGasEmailUrl();
    const promptMsg = "Enter your Google Apps Script Web App URL (ends with /exec):\n\nExample: https://script.google.com/macros/s/AKfycbx.../exec\n\n(See GOOGLE_APPS_SCRIPT_SETUP.md for 2-min setup instructions)";
    const input = window.prompt(promptMsg, current);
    if (input !== null) {
      if (input.trim()) {
        this.setGasEmailUrl(input);
        alert("Google Apps Script Gmail Dispatcher URL saved successfully!");
      } else {
        this.setGasEmailUrl("");
        alert("Google Apps Script URL cleared.");
      }
    }
  },

  async sendRecoveryEmailViaGoogleAppsScript(email, code, userName) {
    const url = this.getGasEmailUrl();
    if (!url) {
      console.info("Google Apps Script URL not configured yet.");
      return { success: false, reason: "no_url" };
    }

    const payload = {
      email: email,
      userName: userName || "Valued Customer",
      code: code,
      appName: "AuraCommerce Luxury Goods",
      expiresMinutes: 30,
      sentAt: new Date().toISOString()
    };

    // 1. Dispatch using mode: 'no-cors' so browser executes the POST request to Google Apps Script
    // without getting blocked by cross-origin redirect CORS checks in modern browsers.
    try {
      await fetch(url, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return { success: true };
    } catch (err) {
      console.warn("GAS dispatch retry:", err);
      // Fallback: Standard fetch
      try {
        await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        });
        return { success: true };
      } catch (e2) {
        console.warn("GAS second attempt:", e2);
        return { success: false, error: e2.message };
      }
    }
  },

  /* ---------------- PASSWORD RESET TOKENS ---------------- */
  async createPasswordResetRequest(email) {
    const cleanEmail = (email || "").trim().toLowerCase();
    const gasUrl = this.getGasEmailUrl();

    // 1. Try live MySQL backend API first
    try {
      const res = await fetch("backend/auth.php?action=forgot_password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, gasUrl: gasUrl })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.success && data.resetData) {
        const resetRecord = {
          email: data.resetData.email,
          userName: data.resetData.userName || "Valued Customer",
          code: data.resetData.code,
          token: data.resetData.token,
          expiresAt: new Date(data.resetData.expiresAt).getTime() || (Date.now() + 30 * 60 * 1000),
          createdAt: new Date().toISOString(),
          emailDispatched: !!data.emailDispatched
        };

        // If client has GAS URL and backend didn't dispatch, trigger client-side dispatch
        if (gasUrl && !resetRecord.emailDispatched) {
          const gasRes = await this.sendRecoveryEmailViaGoogleAppsScript(resetRecord.email, resetRecord.code, resetRecord.userName);
          if (gasRes.success) resetRecord.emailDispatched = true;
        }

        let tokens = [];
        try { tokens = JSON.parse(localStorage.getItem(this.KEYS.RESET_TOKENS)) || []; } catch (e) { tokens = []; }
        tokens = tokens.filter(t => (t.email || "").toLowerCase() !== cleanEmail);
        tokens.push(resetRecord);
        localStorage.setItem(this.KEYS.RESET_TOKENS, JSON.stringify(tokens));

        return { success: true, resetRecord, message: data.message, hasGasConfig: !!gasUrl };
      } else if (!res.ok && data && data.error) {
        return { success: false, message: data.error };
      }
    } catch (e) {
      console.warn("Backend forgot_password offline, using local fallback:", e);
    }

    // 2. Offline / Local fallback
    let user = this.findUserByEmail(cleanEmail);
    if (!user) {
      const namePart = cleanEmail.split('@')[0];
      const displayName = namePart.charAt(0).toUpperCase() + namePart.slice(1);
      user = {
        id: "user-" + Date.now(),
        name: displayName,
        email: cleanEmail,
        role: "customer"
      };
      const users = this.getUsers();
      users.push(user);
      localStorage.setItem(this.KEYS.USERS, JSON.stringify(users));
    }

    // Generate 6-digit verification code & secure token
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const token = "rst_" + Math.random().toString(36).substring(2) + Date.now().toString(36);
    const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes expiration

    let tokens = [];
    try {
      tokens = JSON.parse(localStorage.getItem(this.KEYS.RESET_TOKENS)) || [];
    } catch (e) {
      tokens = [];
    }

    // Filter out old expired or previous tokens for this email
    tokens = tokens.filter(t => (t.email || "").toLowerCase() !== cleanEmail);

    const resetRecord = {
      email: user.email,
      userName: user.name,
      code: code,
      token: token,
      expiresAt: expiresAt,
      createdAt: new Date().toISOString(),
      emailDispatched: false
    };

    if (gasUrl) {
      const gasRes = await this.sendRecoveryEmailViaGoogleAppsScript(resetRecord.email, resetRecord.code, resetRecord.userName);
      if (gasRes.success) resetRecord.emailDispatched = true;
    }

    tokens.push(resetRecord);
    localStorage.setItem(this.KEYS.RESET_TOKENS, JSON.stringify(tokens));

    return {
      success: true,
      resetRecord,
      hasGasConfig: !!gasUrl,
      message: `Verification code generated for ${user.email}`
    };
  },

  verifyResetCode(email, code) {
    let tokens = [];
    try {
      tokens = JSON.parse(localStorage.getItem(this.KEYS.RESET_TOKENS)) || [];
    } catch (e) {
      tokens = [];
    }

    const cleanEmail = (email || "").trim().toLowerCase();
    const record = tokens.find(t => (t.email || "").toLowerCase() === cleanEmail && t.code === (code || "").trim());

    if (!record) {
      return { success: false, message: "Invalid or expired recovery code." };
    }

    if (Date.now() > record.expiresAt) {
      return { success: false, message: "This recovery code has expired. Please request a new one." };
    }

    return { success: true, token: record.token };
  },

  async consumeResetToken(email, token, newPassword, code = "") {
    const cleanEmail = (email || "").trim().toLowerCase();

    // 1. Try live MySQL backend API first
    try {
      const res = await fetch("backend/auth.php?action=reset_password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, code: code, newPassword: newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.success) {
        this.updateUserPassword(cleanEmail, newPassword);
        return { success: true, message: data.message || "Your password has been successfully reset!" };
      } else if (!res.ok && data && data.error) {
        return { success: false, message: data.error };
      }
    } catch (e) {
      console.warn("Backend reset_password offline, using local fallback:", e);
    }

    // 2. Offline / Local fallback
    let tokens = [];
    try {
      tokens = JSON.parse(localStorage.getItem(this.KEYS.RESET_TOKENS)) || [];
    } catch (e) {
      tokens = [];
    }

    const recordIndex = tokens.findIndex(t => (t.email || "").toLowerCase() === cleanEmail && t.token === token);

    if (recordIndex === -1) {
      return { success: false, message: "Invalid security token. Please restart password recovery." };
    }

    // Update password
    const result = this.updateUserPassword(cleanEmail, newPassword);
    if (!result.success) return result;

    // Delete token so it cannot be reused
    tokens.splice(recordIndex, 1);
    localStorage.setItem(this.KEYS.RESET_TOKENS, JSON.stringify(tokens));

    return { success: true, message: "Your password has been successfully reset!" };
  },

  /* ---------------- SHOPPING CART ---------------- */
  getCart() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.CART)) || [];
    } catch (e) {
      return [];
    }
  },

  addToCart(productId, quantity = 1) {
    const products = this.getProducts();
    const product = products.find(p => p.id === productId);
    if (!product) return false;

    const cart = this.getCart();
    const existing = cart.find(item => item.id === productId);

    if (existing) {
      const newQty = existing.quantity + quantity;
      if (newQty > product.stock) {
        existing.quantity = product.stock;
      } else {
        existing.quantity = newQty;
      }
    } else {
      cart.push({
        id: product.id,
        title: product.title,
        price: product.price,
        image: product.image,
        category: product.category,
        quantity: Math.min(quantity, product.stock),
        stock: product.stock
      });
    }

    localStorage.setItem(this.KEYS.CART, JSON.stringify(cart));
    this.emit("aura:cart_updated", { cart });
    return true;
  },

  updateCartQuantity(productId, quantity) {
    let cart = this.getCart();
    const item = cart.find(i => i.id === productId);
    if (!item) return;

    if (quantity <= 0) {
      cart = cart.filter(i => i.id !== productId);
    } else {
      const product = this.getProductById(productId);
      const maxStock = product ? product.stock : 99;
      item.quantity = Math.min(quantity, maxStock);
    }

    localStorage.setItem(this.KEYS.CART, JSON.stringify(cart));
    this.emit("aura:cart_updated", { cart });
  },

  removeFromCart(productId) {
    let cart = this.getCart();
    cart = cart.filter(i => i.id !== productId);
    localStorage.setItem(this.KEYS.CART, JSON.stringify(cart));
    this.emit("aura:cart_updated", { cart });
  },

  clearCart() {
    localStorage.setItem(this.KEYS.CART, JSON.stringify([]));
    this.emit("aura:cart_updated", { cart: [] });
  },

  /* ---------------- ORDERS ---------------- */
  getOrders() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.ORDERS)) || [];
    } catch (e) {
      return INITIAL_DATA.orders;
    }
  },

  async createOrder(orderData) {
    const orders = this.getOrders();
    const newOrder = {
      id: "ORD-" + Math.floor(1000 + Math.random() * 9000),
      trackingNumber: "AURA-EXP-" + Math.floor(100000 + Math.random() * 900000),
      status: "Processing",
      date: new Date().toISOString(),
      ...orderData
    };

    orders.unshift(newOrder);
    localStorage.setItem(this.KEYS.ORDERS, JSON.stringify(orders));

    // Deduct stock from products
    const products = this.getProducts();
    if (Array.isArray(newOrder.items)) {
      newOrder.items.forEach(item => {
        const product = products.find(p => p.id === item.id);
        if (product) {
          product.stock = Math.max(0, product.stock - item.quantity);
        }
      });
      localStorage.setItem(this.KEYS.PRODUCTS, JSON.stringify(products));
    }

    this.clearCart();
    this.emit("aura:orders_changed", { orders });
    this.emit("aura:products_changed", { products });

    // Sync order to live MySQL backend
    try {
      const res = await fetch("backend/orders.php?action=create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newOrder)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.success) {
        console.log("✅ Order successfully recorded in live MySQL database:", newOrder.id);
        return { ...newOrder, recordedInDb: true };
      } else {
        console.error("❌ MySQL Order Save Failed (backend/orders.php):", res.status, data);
      }
    } catch (e) {
      console.warn("Backend orders sync offline or network error:", e);
    }

    return newOrder;
  },

  async updateOrderStatus(orderId, status) {
    const orders = this.getOrders();
    const order = orders.find(o => o.id === orderId);
    if (order) {
      order.status = status;
      localStorage.setItem(this.KEYS.ORDERS, JSON.stringify(orders));
      this.emit("aura:orders_changed", { orders });

      // Status sync to PHP MySQL backend
      try {
        const res = await fetch("backend/orders.php?action=update_status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: orderId, status })
        });
        if (res.ok) {
          console.log(`✅ Order ${orderId} status updated in live MySQL database to: ${status}`);
        }
      } catch (e) {
        console.warn("Backend order status sync offline:", e);
      }

      return true;
    }
    return false;
  },

  /* ---------------- WISHLIST ---------------- */
  getWishlist() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.WISHLIST)) || [];
    } catch (e) {
      return [];
    }
  },

  toggleWishlist(productId) {
    let wishlist = this.getWishlist();
    const exists = wishlist.includes(productId);
    if (exists) {
      wishlist = wishlist.filter(id => id !== productId);
    } else {
      wishlist.push(productId);
    }
    localStorage.setItem(this.KEYS.WISHLIST, JSON.stringify(wishlist));
    this.emit("aura:wishlist_changed", { wishlist, productId, isAdded: !exists });
    return !exists;
  },

  /* ---------------- CURRENCY (EXCLUSIVELY KSH) ---------------- */
  getCurrency() {
    return "KSH";
  },

  setCurrency() {
    // Locked to KSH - No other option
    localStorage.setItem(this.KEYS.CURRENCY, "KSH");
    this.emit("aura:currency_changed", { currency: "KSH" });
  },

  formatPrice(amount) {
    const val = Number(amount) || 0;
    return `KSh ${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
};

// Auto-initialize on script load
Storage.init();
