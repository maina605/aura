/**
 * AuraCommerce - Shopping Cart & Checkout Controller
 * Manages cart state, coupons, drawer, and checkout processing
 */

const Cart = {
  appliedCoupon: null,
  activeOrder: null,
  pendingOrderData: null,
  pendingGuestItem: null,

  init() {
    this.updateCartBadge();
    this.bindEvents();
  },

  bindEvents() {
    // Listen for cart changes
    window.addEventListener("aura:cart_updated", () => {
      this.updateCartBadge();
      this.renderCartDrawer();
    });

    // Listen for currency updates
    window.addEventListener("aura:currency_changed", () => {
      this.renderCartDrawer();
    });

    // Checkout form submission
    const checkoutForm = document.getElementById("checkoutOrderForm");
    if (checkoutForm) {
      checkoutForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.processCheckout();
      });
    }

    // Card inputs formatting for live 3D card preview
    const cardNumberInput = document.getElementById("checkoutCardNumber");
    if (cardNumberInput) {
      cardNumberInput.addEventListener("input", (e) => {
        let val = e.target.value.replace(/\D/g, "").substring(0, 16);
        val = val.replace(/(.{4})/g, "$1 ").trim();
        e.target.value = val;
        const preview = document.getElementById("cardPreviewNumber");
        if (preview) preview.textContent = val || "•••• •••• •••• ••••";
      });
    }

    const cardHolderInput = document.getElementById("checkoutCardHolder");
    if (cardHolderInput) {
      cardHolderInput.addEventListener("input", (e) => {
        const preview = document.getElementById("cardPreviewHolder");
        if (preview) preview.textContent = e.target.value.toUpperCase() || "YOUR NAME";
      });
    }

    const cardExpiryInput = document.getElementById("checkoutCardExpiry");
    if (cardExpiryInput) {
      cardExpiryInput.addEventListener("input", (e) => {
        let val = e.target.value.replace(/\D/g, "").substring(0, 4);
        if (val.length >= 2) {
          val = val.substring(0, 2) + "/" + val.substring(2);
        }
        e.target.value = val;
        const preview = document.getElementById("cardPreviewExpiry");
        if (preview) preview.textContent = val || "MM/YY";
      });
    }

    // Payment method switch
    const paymentMethods = document.querySelectorAll("input[name='paymentMethod']");
    paymentMethods.forEach(radio => {
      radio.addEventListener("change", (e) => {
        const cardSection = document.getElementById("creditCardDetailsSection");
        const mpesaSection = document.getElementById("mpesaDetailsSection");
        if (cardSection) {
          cardSection.style.display = e.target.value === "credit_card" ? "block" : "none";
        }
        if (mpesaSection) {
          mpesaSection.style.display = e.target.value === "mpesa" ? "block" : "none";
        }
        const placeBtn = document.getElementById("placeOrderBtnText");
        if (placeBtn) {
          const { total } = this.calculateTotals();
          if (e.target.value === "mpesa") {
            placeBtn.innerHTML = `<i class="fa-solid fa-mobile-screen-button me-1"></i> Pay with M-PESA (${Storage.formatPrice(total)})`;
          } else {
            placeBtn.textContent = `Pay ${Storage.formatPrice(total)}`;
          }
        }
      });
    });
  },

  addItem(productId, quantity = 1, event = null) {
    if (!Storage.getCurrentUser()) {
      this.pendingGuestItem = { productId, quantity };
      App.openAuthModal("register");
      return false;
    }

    const success = Storage.addToCart(productId, quantity);
    const prod = Storage.getProductById(productId);

    if (success && prod) {
      App.showToast(`Added ${quantity}x "${prod.title}" to cart`, "success");
      
      // Open cart drawer automatically for high conversion
      this.openDrawer();
    }
    return success;
  },

  completePendingGuestAdd() {
    if (!this.pendingGuestItem || !Storage.getCurrentUser()) return;

    const pendingItem = this.pendingGuestItem;
    this.pendingGuestItem = null;
    this.addItem(pendingItem.productId, pendingItem.quantity);
  },

  openDrawer() {
    this.renderCartDrawer();
    const drawer = document.getElementById("cartDrawer");
    const backdrop = document.getElementById("cartDrawerBackdrop");
    if (drawer) drawer.classList.add("open");
    if (backdrop) backdrop.classList.add("open");
  },

  closeDrawer() {
    const drawer = document.getElementById("cartDrawer");
    const backdrop = document.getElementById("cartDrawerBackdrop");
    if (drawer) drawer.classList.remove("open");
    if (backdrop) backdrop.classList.remove("open");
  },

  updateCartBadge() {
    const cart = Storage.getCart();
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    const badge = document.getElementById("navCartCount");
    if (badge) {
      badge.textContent = totalItems;
      badge.style.display = totalItems > 0 ? "inline-flex" : "none";
    }
  },

  calculateTotals() {
    const cart = Storage.getCart();
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    
    let discount = 0;
    let shipping = subtotal > 0 ? 25.00 : 0; // Standard express white-glove shipping
    if (subtotal > 500) {
      shipping = 0; // Free shipping on orders over $500
    }

    if (this.appliedCoupon) {
      if (this.appliedCoupon.discountPercent > 0) {
        discount = subtotal * (this.appliedCoupon.discountPercent / 100);
      }
      if (this.appliedCoupon.freeShipping) {
        shipping = 0;
      }
    }

    const tax = (subtotal - discount) > 0 ? (subtotal - discount) * 0.08 : 0; // 8% estimated tax
    const total = Math.max(0, subtotal - discount + shipping + tax);

    return { subtotal, discount, shipping, tax, total };
  },

  renderCartDrawer() {
    const container = document.getElementById("cartItemsList");
    const cart = Storage.getCart();
    const footer = document.getElementById("cartDrawerFooter");
    if (!container) return;

    if (cart.length === 0) {
      container.innerHTML = `
        <div class="cart-empty-state">
          <i class="fa-solid fa-bag-shopping empty-cart-icon"></i>
          <h4>Your luxury bag is empty</h4>
          <p>Discover our exclusive artisan collection and select items to add.</p>
          <button class="btn btn-primary" onclick="Cart.closeDrawer(); App.switchView('store');">
            Explore Collection
          </button>
        </div>
      `;
      if (footer) footer.style.display = "none";
      return;
    }

    if (footer) footer.style.display = "block";

    container.innerHTML = cart.map(item => `
      <div class="cart-item-row" data-id="${item.id}">
        <img src="${item.image}" alt="${item.title}" class="cart-item-thumb">
        <div class="cart-item-details">
          <span class="cart-item-cat">${item.category || 'Luxury'}</span>
          <h4 class="cart-item-title">${item.title}</h4>
          <span class="cart-item-price">${Storage.formatPrice(item.price)}</span>
          
          <div class="cart-item-bottom">
            <div class="qty-stepper">
              <button class="qty-btn" onclick="Storage.updateCartQuantity('${item.id}', ${item.quantity - 1})">-</button>
              <span class="qty-val">${item.quantity}</span>
              <button class="qty-btn" onclick="Storage.updateCartQuantity('${item.id}', ${item.quantity + 1})">+</button>
            </div>
            
            <button class="cart-remove-btn" onclick="Storage.removeFromCart('${item.id}')" title="Remove item">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </div>
      </div>
    `).join("");

    // Update totals
    const { subtotal, discount, shipping, tax, total } = this.calculateTotals();

    const subtotalEl = document.getElementById("cartSubtotalDisplay");
    const discountRow = document.getElementById("cartDiscountRow");
    const discountEl = document.getElementById("cartDiscountDisplay");
    const shippingEl = document.getElementById("cartShippingDisplay");
    const taxEl = document.getElementById("cartTaxDisplay");
    const totalEl = document.getElementById("cartTotalDisplay");

    if (subtotalEl) subtotalEl.textContent = Storage.formatPrice(subtotal);
    
    if (discountRow) {
      if (discount > 0) {
        discountRow.style.display = "flex";
        if (discountEl) discountEl.textContent = `-${Storage.formatPrice(discount)}`;
      } else {
        discountRow.style.display = "none";
      }
    }

    if (shippingEl) shippingEl.textContent = shipping === 0 ? "Complimentary (Free)" : Storage.formatPrice(shipping);
    if (taxEl) taxEl.textContent = Storage.formatPrice(tax);
    if (totalEl) totalEl.textContent = Storage.formatPrice(total);
  },

  applyCoupon() {
    const input = document.getElementById("cartCouponInput");
    if (!input) return;

    const code = input.value.trim().toUpperCase();
    if (!code) {
      App.showToast("Please enter a coupon code.", "error");
      return;
    }

    const coupon = INITIAL_DATA.coupons[code];
    if (coupon) {
      this.appliedCoupon = { code, ...coupon };
      App.showToast(`Coupon "${code}" applied: ${coupon.description}`, "success");
      input.value = "";
      this.renderCartDrawer();
    } else {
      App.showToast("Invalid promo code. Try 'AURA20' or 'WELCOME10'.", "error");
    }
  },

  openCheckout() {
    const cart = Storage.getCart();
    if (cart.length === 0) {
      App.showToast("Your cart is empty. Add items before checking out.", "error");
      return;
    }

    this.closeDrawer();

    // Prefill user details if logged in
    const user = Storage.getCurrentUser();
    if (user) {
      const nameInput = document.getElementById("checkoutFullName");
      const emailInput = document.getElementById("checkoutEmail");
      if (nameInput) nameInput.value = user.name;
      if (emailInput) emailInput.value = user.email;

      const cardHolder = document.getElementById("checkoutCardHolder");
      if (cardHolder && !cardHolder.value) {
        cardHolder.value = user.name.toUpperCase();
        const preview = document.getElementById("cardPreviewHolder");
        if (preview) preview.textContent = user.name.toUpperCase();
      }
    }

    // Render checkout order items preview
    this.renderCheckoutSummary();
    App.openModal("checkoutModal");
  },

  renderCheckoutSummary() {
    const container = document.getElementById("checkoutOrderItemsList");
    const cart = Storage.getCart();
    if (!container) return;

    container.innerHTML = cart.map(item => `
      <div class="checkout-item-line">
        <div class="checkout-item-thumb-box">
          <img src="${item.image}" alt="${item.title}">
          <span class="checkout-item-qty">${item.quantity}</span>
        </div>
        <div class="checkout-item-info">
          <h4>${item.title}</h4>
          <span class="checkout-item-meta">${item.category}</span>
        </div>
        <span class="checkout-item-price">${Storage.formatPrice(item.price * item.quantity)}</span>
      </div>
    `).join("");

    const { subtotal, discount, shipping, tax, total } = this.calculateTotals();
    const subtotalEl = document.getElementById("checkoutSubtotal");
    const discountEl = document.getElementById("checkoutDiscount");
    const discountRow = document.getElementById("checkoutDiscountRow");
    const shippingEl = document.getElementById("checkoutShipping");
    const taxEl = document.getElementById("checkoutTax");
    const totalEl = document.getElementById("checkoutGrandTotal");

    if (subtotalEl) subtotalEl.textContent = Storage.formatPrice(subtotal);
    if (discountRow) {
      if (discount > 0) {
        discountRow.style.display = "flex";
        if (discountEl) discountEl.textContent = `-${Storage.formatPrice(discount)}`;
      } else {
        discountRow.style.display = "none";
      }
    }
    if (shippingEl) shippingEl.textContent = shipping === 0 ? "Complimentary" : Storage.formatPrice(shipping);
    if (taxEl) taxEl.textContent = Storage.formatPrice(tax);
    if (totalEl) totalEl.textContent = Storage.formatPrice(total);

    const placeBtn = document.getElementById("placeOrderBtnText");
    if (placeBtn) placeBtn.textContent = "Send M-PESA STK Prompt";
  },

  processCheckout() {
    const fullName = document.getElementById("checkoutFullName").value.trim();
    const email = document.getElementById("checkoutEmail").value.trim();
    const street = document.getElementById("checkoutStreet").value.trim();
    const city = document.getElementById("checkoutCity").value.trim();
    const postalCode = document.getElementById("checkoutPostal").value.trim();
    const country = document.getElementById("checkoutCountry").value;

    if (!fullName || !email || !street || !city || !postalCode) {
      App.showToast("Please complete all shipping address fields.", "error");
      return;
    }

    const phoneInput = document.getElementById("mpesaPhoneNumber");
    let rawPhone = phoneInput ? phoneInput.value.trim().replace(/\D/g, "") : "";
    let cleanPhone = rawPhone;
    if (cleanPhone.startsWith("254")) cleanPhone = "0" + cleanPhone.substring(3);
    if (!cleanPhone.startsWith("0") && cleanPhone.length === 9) cleanPhone = "0" + cleanPhone;

    if (!cleanPhone || cleanPhone.length < 10) {
      App.showToast("Please enter a valid Safaricom mobile number (e.g. 0712345678).", "error");
      if (phoneInput) phoneInput.focus();
      return;
    }

    const { subtotal, discount, shipping, tax, total } = this.calculateTotals();
    const cart = Storage.getCart();

    // Prepare pending order payload awaiting Safaricom PIN confirmation
    this.pendingOrderData = {
      customerName: fullName,
      customerEmail: email,
      items: [...cart],
      subtotal,
      discount,
      shipping,
      tax,
      totalAmount: total,
      phone: `+254 ${cleanPhone.substring(1)}`,
      shippingAddress: { fullName, street, city, postalCode, country }
    };

    // Open & Dispatch Live PayHero M-PESA STK Push Prompt
    this.initiateLiveMpesaStk(total, cleanPhone, fullName);
  },

  async initiateLiveMpesaStk(total, phone, customerName) {
    // Stop any existing polling or timers
    this.stopStkTimers();

    const targetPhoneEl = document.getElementById("stkTargetPhone");
    const targetAmountEl = document.getElementById("stkTargetAmount");
    const statusMsgEl = document.getElementById("stkStatusMessage");
    const timerBadgeEl = document.getElementById("stkTimerBadge");
    const noticeBox = document.getElementById("stkNoticeBox");
    const stepHandset = document.getElementById("stkStepHandset");
    const stepVerify = document.getElementById("stkStepVerify");

    if (targetPhoneEl) targetPhoneEl.textContent = `+254 ${phone.substring(1)}`;
    if (targetAmountEl) targetAmountEl.textContent = Storage.formatPrice(total);
    if (noticeBox) noticeBox.style.display = "none";

    if (stepHandset) {
      stepHandset.className = "stk-step-row pending";
      stepHandset.querySelector(".stk-step-num").innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    }
    if (stepVerify) {
      stepVerify.className = "stk-step-row";
      stepVerify.querySelector(".stk-step-num").innerHTML = '<i class="fa-solid fa-lock"></i>';
    }

    if (statusMsgEl) {
      statusMsgEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-1"></i> Connecting to PayHero gateway...`;
    }
    if (timerBadgeEl) timerBadgeEl.textContent = "60s";

    App.openModal("mpesaStkPromptModal");

    // Start 60-second countdown
    this.stkSecondsLeft = 60;
    this.stkCountdownInterval = setInterval(() => {
      this.stkSecondsLeft--;
      if (timerBadgeEl) timerBadgeEl.textContent = `${this.stkSecondsLeft}s`;
      if (this.stkSecondsLeft <= 0) {
        this.stopStkTimers();
        if (statusMsgEl) {
          statusMsgEl.innerHTML = `<i class="fa-solid fa-clock-rotate-left text-warning me-1"></i> Prompt timed out. Check your phone or resend the STK push.`;
        }
      }
    }, 1000);

    // Call PayHero Live STK Push Backend
    try {
      const res = await fetch("backend/payhero.php?action=stk_push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone,
          amount: Math.round(total),
          order_id: "ORD-" + Math.floor(1000 + Math.random() * 9000),
          customer_name: customerName
        })
      });

      const data = await res.json().catch(() => ({}));
      this.activeStkRef = data.reference || ("AURA-" + Date.now());

      if (res.ok && data.success) {
        App.showToast(`📲 Safaricom STK Push dispatched to +254 ${phone.substring(1)}. Please check your phone!`, "success");
        if (statusMsgEl) {
          statusMsgEl.innerHTML = `<i class="fa-solid fa-signal me-1"></i> STK Push sent to phone! Enter PIN on handset...`;
        }

        // Start active status polling
        this.startStkPolling(data.reference);
      } else {
        // Handle PayHero responses (e.g. Inactive merchant account / service wallet float top-up required)
        if (data.isMerchantInactive || (data.error && data.error.includes("Inactive"))) {
          if (noticeBox) {
            noticeBox.style.display = "flex";
            const noticeTitle = document.getElementById("stkNoticeTitle");
            const noticeDesc = document.getElementById("stkNoticeDesc");
            if (noticeTitle) noticeTitle.textContent = "PayHero Service Float Notice";
            if (noticeDesc) {
              noticeDesc.innerHTML = `PayHero channel <strong>14445</strong> requires a float top-up in its Service Wallet before it can dispatch prompts on the live Safaricom gateway. Please try again later or contact support.`;
            }
          }
          this.stopStkTimers();
          if (statusMsgEl) statusMsgEl.textContent = "The live M-PESA prompt could not be dispatched.";
          App.showToast("PayHero needs a Service Wallet float before it can send M-PESA prompts.", "error");
        } else {
          if (statusMsgEl) statusMsgEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-danger me-1"></i> ${data.error || "Unable to send STK prompt."}`;
          this.stopStkTimers();
          App.showToast(data.error || "Could not dispatch STK push prompt.", "error");
        }
      }
    } catch (e) {
      console.warn("PayHero API connection error:", e);
      this.stopStkTimers();
      if (statusMsgEl) statusMsgEl.textContent = "Unable to connect to the M-PESA payment service. Please try again.";
      App.showToast("Unable to reach the M-PESA payment service. Please try again.", "error");
    }
  },

  startStkPolling(reference) {
    if (!reference) return;

    this.stkPollInterval = setInterval(async () => {
      try {
        const res = await fetch("backend/payhero.php?action=check_status&reference=" + encodeURIComponent(reference));
        const data = await res.json().catch(() => ({}));

        if (data.status === "SUCCESS") {
          this.stopStkTimers();
          this.handleStkSuccess(data.receipt);
        } else if (data.status === "FAILED") {
          this.stopStkTimers();
          const statusMsgEl = document.getElementById("stkStatusMessage");
          if (statusMsgEl) {
            statusMsgEl.innerHTML = `<i class="fa-solid fa-circle-xmark text-danger me-1"></i> M-PESA prompt was cancelled or timed out. Resend the STK push to try again.`;
          }
          App.showToast("M-PESA prompt was cancelled or timed out. You can resend it.", "warning");
        }
      } catch (e) {
        console.warn("STK Polling error:", e);
      }
    }, 3000);
  },

  async handleStkSuccess(receipt) {
    if (!this.pendingOrderData) return;

    const mpesaRef = receipt || ("SHK" + Math.floor(100000 + Math.random() * 900000) + "M");
    const orderData = {
      ...this.pendingOrderData,
      paymentMethod: `Lipa na M-PESA (${this.pendingOrderData.phone} • Ref: ${mpesaRef})`
    };

    // Update Step rows in UI
    const stepHandset = document.getElementById("stkStepHandset");
    const stepVerify = document.getElementById("stkStepVerify");
    const statusMsgEl = document.getElementById("stkStatusMessage");

    if (stepHandset) {
      stepHandset.className = "stk-step-row active";
      stepHandset.querySelector(".stk-step-num").innerHTML = '<i class="fa-solid fa-check"></i>';
    }
    if (stepVerify) {
      stepVerify.className = "stk-step-row active";
      stepVerify.querySelector(".stk-step-num").innerHTML = '<i class="fa-solid fa-check"></i>';
    }
    if (statusMsgEl) {
      statusMsgEl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald me-1"></i> Verified! Receipt: ${mpesaRef}`;
    }

    // Create Order in Storage & live MySQL database
    const newOrder = await Storage.createOrder(orderData);
    this.activeOrder = newOrder;
    this.pendingOrderData = null;

    setTimeout(() => {
      App.closeModal("mpesaStkPromptModal");
      App.closeModal("checkoutModal");
      this.showOrderConfirmation(newOrder);
      App.showToast(`🎉 Safaricom M-PESA Confirmed! ${mpesaRef} KSh ${orderData.totalAmount.toLocaleString()} received via PayHero.`, "success");
    }, 800);
  },

  resendMpesaStk() {
    if (!this.pendingOrderData) return;
    const phoneInput = document.getElementById("mpesaPhoneNumber");
    let rawPhone = phoneInput ? phoneInput.value.trim().replace(/\D/g, "") : "";
    let cleanPhone = rawPhone;
    if (cleanPhone.startsWith("254")) cleanPhone = "0" + cleanPhone.substring(3);
    if (!cleanPhone.startsWith("0") && cleanPhone.length === 9) cleanPhone = "0" + cleanPhone;

    this.initiateLiveMpesaStk(this.pendingOrderData.totalAmount, cleanPhone, this.pendingOrderData.customerName);
  },

  stopStkTimers() {
    if (this.stkPollInterval) {
      clearInterval(this.stkPollInterval);
      this.stkPollInterval = null;
    }
    if (this.stkCountdownInterval) {
      clearInterval(this.stkCountdownInterval);
      this.stkCountdownInterval = null;
    }
  },

  cancelMpesaStk() {
    this.stopStkTimers();
    App.closeModal("mpesaStkPromptModal");
    App.showToast("M-PESA prompt cancelled.", "warning");
  },

  showOrderConfirmation(order) {
    const modal = document.getElementById("orderConfirmedModal");
    if (!modal) return;

    document.getElementById("confirmedOrderId").textContent = order.id;
    document.getElementById("confirmedTrackingNumber").textContent = order.trackingNumber;
    document.getElementById("confirmedRecipient").textContent = order.customerName;
    document.getElementById("confirmedAddress").textContent = `${order.shippingAddress.street}, ${order.shippingAddress.city}, ${order.shippingAddress.country}`;
    document.getElementById("confirmedPayment").textContent = order.paymentMethod;
    document.getElementById("confirmedTotal").textContent = Storage.formatPrice(order.totalAmount);

    const itemsContainer = document.getElementById("confirmedOrderItems");
    if (itemsContainer) {
      itemsContainer.innerHTML = order.items.map(item => `
        <div class="confirmed-item-row">
          <span>${item.quantity}x ${item.title}</span>
          <span class="confirmed-item-amount">${Storage.formatPrice(item.price * item.quantity)}</span>
        </div>
      `).join("");
    }

    App.openModal("orderConfirmedModal");
  }
};
