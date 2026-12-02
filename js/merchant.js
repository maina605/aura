/**
 * AuraCommerce - Businessman / Merchant Portal Controller
 * Complete product management, catalog inventory, sales analytics, and order fulfillment
 */

const Merchant = {
  currentTab: "products",
  searchQuery: "",
  categoryFilter: "All",
  messages: [],
  editingProductId: null,
  cameraStream: null,
  cameraFacingMode: "environment",
  capturedSnapshotDataUrl: null,
  cropSourceImage: null,
  cropSourceUrl: "",
  cropSelection: null,
  cropPointerStart: null,

  init() {
    this.bindEvents();
    this.renderDashboardStats();
    this.renderProductsTable();
    this.renderOrdersTable();
    this.populateImagePresets();
    this.updateCategoryOptions();
  },

  bindEvents() {
    // Listen for product changes
    window.addEventListener("aura:products_changed", () => {
      this.renderDashboardStats();
      this.renderProductsTable();
      this.updateCategoryOptions();
    });

    // Listen for order changes
    window.addEventListener("aura:orders_changed", () => {
      this.renderDashboardStats();
      this.renderOrdersTable();
    });

    const messagesList = document.getElementById("merchantMessagesList");
    if (messagesList) {
      messagesList.addEventListener("submit", (event) => {
        const form = event.target.closest(".merchant-message-reply-form");
        if (!form) return;
        this.replyToMessage(form, event);
      });
    }

    // Merchant search
    const searchInput = document.getElementById("merchantProductSearch");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this.renderProductsTable();
      });
    }

    // Category filter
    const catSelect = document.getElementById("merchantCategoryFilter");
    if (catSelect) {
      catSelect.addEventListener("change", (e) => {
        this.categoryFilter = e.target.value;
        this.renderProductsTable();
      });
    }

    // Add / Edit Product form submit
    const productForm = document.getElementById("merchantProductForm");
    if (productForm) {
      productForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.saveProductForm();
      });
    }

    // Image preset change
    const presetSelect = document.getElementById("prodPresetSelect");
    if (presetSelect) {
      presetSelect.addEventListener("change", (e) => {
        if (e.target.value) {
          document.getElementById("prodImageUrl").value = e.target.value;
          this.cropSourceImage = null;
          this.cropSourceUrl = "";
          this.previewProductImage(e.target.value);
          const cropButton = document.getElementById("prodCropImageBtn");
          if (cropButton) cropButton.disabled = false;
        }
      });
    }

    // Image URL change
    const urlInput = document.getElementById("prodImageUrl");
    if (urlInput) {
      urlInput.addEventListener("input", (e) => {
        if (e.target.value !== this.cropSourceUrl) {
          this.cropSourceImage = null;
          this.cropSourceUrl = "";
        }
        this.previewProductImage(e.target.value);
        const cropButton = document.getElementById("prodCropImageBtn");
        if (cropButton) cropButton.disabled = !e.target.value.trim();
      });
    }

    const galleryInput = document.getElementById("prodGalleryImageFile");
    if (galleryInput) {
      galleryInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) this.compressAndSetImage(file, false);
        e.target.value = "";
      });
    }

    const cameraFileInput = document.getElementById("prodCameraCaptureFile");
    if (cameraFileInput) {
      cameraFileInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) this.compressAndSetImage(file, true);
        e.target.value = "";
      });
    }

    const cropCanvas = document.getElementById("productCropCanvas");
    if (cropCanvas) {
      cropCanvas.addEventListener("pointerdown", (e) => this.startCropSelection(e));
      cropCanvas.addEventListener("pointermove", (e) => this.updateCropSelection(e));
      cropCanvas.addEventListener("pointerup", (e) => this.finishCropSelection(e));
      cropCanvas.addEventListener("pointercancel", () => { this.cropPointerStart = null; });
    }
  },

  compressAndSetImage(file, isCamera = false) {
    if (file.type && !file.type.startsWith("image/")) {
      App.showToast("Choose a valid image file for the product photo.", "error");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      App.showToast("Could not read the selected product photo.", "error");
    };
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => {
        App.showToast("The selected file could not be decoded as an image.", "error");
      };
      img.onload = () => {
        this.cropSourceImage = img;
        const canvas = document.createElement("canvas");
        const maxDim = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          App.showToast("Could not process the selected product photo.", "error");
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.78);
        document.getElementById("prodImageUrl").value = compressedDataUrl;
        this.cropSourceUrl = compressedDataUrl;
        this.previewProductImage(compressedDataUrl);
        this.setImageSourceBadge(isCamera ? "Phone camera" : "Gallery / file", isCamera ? "fa-camera" : "fa-images");
        const cropButton = document.getElementById("prodCropImageBtn");
        if (cropButton) cropButton.disabled = false;
        if (isCamera) {
          this.capturedSnapshotDataUrl = compressedDataUrl;
          App.showToast("Product photo optimized and loaded from phone camera!", "success");
        } else {
          App.showToast("Product photo loaded from gallery/files and optimized!", "success");
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  },

  populateImagePresets() {
    const select = document.getElementById("prodPresetSelect");
    if (!select) return;

    select.innerHTML = `<option value="">-- Choose High-Res Preset Image --</option>` +
      INITIAL_DATA.imagePresets.map(preset => `
        <option value="${preset.url}">${preset.label}</option>
      `).join("");
  },

  previewProductImage(src) {
    const preview = document.getElementById("prodImagePreview");
    if (preview) {
      preview.src = src || "assets/images/watch.jpg";
      preview.style.display = "block";
    }
  },

  setImageSourceBadge(label, icon = "fa-camera") {
    const badge = document.getElementById("prodImageSourceBadge");
    if (!badge) return;
    badge.innerHTML = `<i class="fa-solid ${icon}"></i> ${label}`;
    badge.style.display = "inline-flex";
  },

  openGalleryPicker() {
    this.closeCameraModal();
    const input = document.getElementById("prodGalleryImageFile");
    if (input) input.click();
  },

  async openCropModal() {
    const imageUrl = document.getElementById("prodImageUrl").value.trim();
    if (!imageUrl) {
      App.showToast("Choose or take a product image before cropping.", "warning");
      return;
    }

    if (this.cropSourceImage && this.cropSourceUrl === imageUrl) {
      App.openModal("productImageCropModal");
      requestAnimationFrame(() => this.initializeCropCanvas());
      return;
    }

    const image = new Image();
    if (/^https?:\/\//i.test(imageUrl) && new URL(imageUrl, window.location.href).origin !== window.location.origin) {
      image.crossOrigin = "anonymous";
    }
    image.onload = () => {
      this.cropSourceImage = image;
      this.cropSourceUrl = imageUrl;
      App.openModal("productImageCropModal");
      requestAnimationFrame(() => this.initializeCropCanvas());
    };
    image.onerror = () => {
      App.showToast("This image could not be opened for cropping. Choose a local photo or another image URL.", "error");
    };
    image.src = imageUrl;
  },

  initializeCropCanvas() {
    const canvas = document.getElementById("productCropCanvas");
    const image = this.cropSourceImage;
    if (!canvas || !image) return;

    const scale = Math.min(1, 960 / image.naturalWidth, 600 / image.naturalHeight);
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    this.cropSelection = {
      x: canvas.width * 0.1,
      y: canvas.height * 0.1,
      width: canvas.width * 0.8,
      height: canvas.height * 0.8
    };
    this.drawCropCanvas();
  },

  drawCropCanvas() {
    const canvas = document.getElementById("productCropCanvas");
    const image = this.cropSourceImage;
    const selection = this.cropSelection;
    const context = canvas && canvas.getContext("2d");
    if (!canvas || !image || !selection || !context) return;

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(0, 0, 0, 0.58)";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.beginPath();
    context.rect(selection.x, selection.y, selection.width, selection.height);
    context.clip();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.restore();
    context.strokeStyle = "#f4d36a";
    context.lineWidth = Math.max(2, canvas.width / 400);
    context.setLineDash([8, 5]);
    context.strokeRect(selection.x, selection.y, selection.width, selection.height);
    context.setLineDash([]);
  },

  cropCanvasPoint(event) {
    const canvas = document.getElementById("productCropCanvas");
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(canvas.width, (event.clientX - rect.left) * canvas.width / rect.width)),
      y: Math.max(0, Math.min(canvas.height, (event.clientY - rect.top) * canvas.height / rect.height))
    };
  },

  startCropSelection(event) {
    const canvas = document.getElementById("productCropCanvas");
    if (!canvas || !this.cropSourceImage) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    this.cropPointerStart = this.cropCanvasPoint(event);
    this.cropSelection = { x: this.cropPointerStart.x, y: this.cropPointerStart.y, width: 0, height: 0 };
    this.drawCropCanvas();
  },

  updateCropSelection(event) {
    if (!this.cropPointerStart) return;
    const point = this.cropCanvasPoint(event);
    this.cropSelection = {
      x: Math.min(this.cropPointerStart.x, point.x),
      y: Math.min(this.cropPointerStart.y, point.y),
      width: Math.abs(point.x - this.cropPointerStart.x),
      height: Math.abs(point.y - this.cropPointerStart.y)
    };
    this.drawCropCanvas();
  },

  finishCropSelection(event) {
    if (!this.cropPointerStart) return;
    this.updateCropSelection(event);
    this.cropPointerStart = null;
    if (this.cropSelection.width < 8 || this.cropSelection.height < 8) {
      App.showToast("Drag across the image to draw a larger crop selection.", "info");
      this.resetCropSelection();
    }
  },

  resetCropSelection() {
    const canvas = document.getElementById("productCropCanvas");
    if (!canvas) return;
    this.cropSelection = {
      x: canvas.width * 0.05,
      y: canvas.height * 0.05,
      width: canvas.width * 0.9,
      height: canvas.height * 0.9
    };
    this.drawCropCanvas();
  },

  applyImageCrop() {
    const image = this.cropSourceImage;
    const canvas = document.getElementById("productCropCanvas");
    const selection = this.cropSelection;
    if (!image || !canvas || !selection || selection.width < 1 || selection.height < 1) {
      App.showToast("Select an area of the image to crop first.", "warning");
      return;
    }

    const sourceX = selection.x * image.naturalWidth / canvas.width;
    const sourceY = selection.y * image.naturalHeight / canvas.height;
    const sourceWidth = selection.width * image.naturalWidth / canvas.width;
    const sourceHeight = selection.height * image.naturalHeight / canvas.height;
    const outputScale = Math.min(1, 800 / Math.max(sourceWidth, sourceHeight));
    const output = document.createElement("canvas");
    output.width = Math.max(1, Math.round(sourceWidth * outputScale));
    output.height = Math.max(1, Math.round(sourceHeight * outputScale));
    const context = output.getContext("2d");
    if (!context) {
      App.showToast("Could not crop the selected image.", "error");
      return;
    }

    try {
      context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, output.width, output.height);
      const croppedImage = output.toDataURL("image/jpeg", 0.82);
      document.getElementById("prodImageUrl").value = croppedImage;
      this.previewProductImage(croppedImage);
      this.cropSourceUrl = croppedImage;
      const croppedSource = new Image();
      croppedSource.onload = () => { this.cropSourceImage = croppedSource; };
      croppedSource.src = croppedImage;
      this.setImageSourceBadge("Cropped image", "fa-crop-simple");
      const cropButton = document.getElementById("prodCropImageBtn");
      if (cropButton) cropButton.disabled = false;
      this.closeCropModal();
      App.showToast("Crop applied to the product image.", "success");
    } catch (error) {
      console.warn("Could not export the cropped image:", error);
      App.showToast("This image source does not allow cropping. Choose a local photo or another image URL.", "error");
    }
  },

  closeCropModal() {
    App.closeModal("productImageCropModal");
    this.cropPointerStart = null;
  },

  /* ---------------- LIVE CAMERA SNAPSHOT CONTROLLER ---------------- */
  async openCameraModal() {
    App.openModal("cameraViewfinderModal");
    this.resetCameraUI();
    await this.startCameraStream();
  },

  async startCameraStream() {
    const video = document.getElementById("cameraVideoFeed");
    const errorBox = document.getElementById("cameraErrorMessage");
    const errorText = document.getElementById("cameraErrorText");

    if (errorBox) errorBox.style.display = "none";
    const shutterButton = document.querySelector("#cameraLiveControls .shutter-capture-button");
    if (shutterButton) shutterButton.disabled = true;
    this.stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (errorBox && errorText) {
        errorText.textContent = "Live webcam is unavailable here. Use Phone Camera or Gallery / Files to choose a product photo.";
        errorBox.style.display = "block";
      }
      return;
    }

    try {
      const constraints = {
        video: {
          facingMode: this.cameraFacingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.cameraStream = stream;
      if (video) {
        video.srcObject = stream;
        video.style.display = "block";
        await video.play();
        if (shutterButton) shutterButton.disabled = false;
      }
    } catch (err) {
      console.warn("Could not access environment camera:", err);
      this.stopCameraStream();
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        this.cameraStream = fallbackStream;
        if (video) {
          video.srcObject = fallbackStream;
          video.style.display = "block";
          await video.play();
          if (shutterButton) shutterButton.disabled = false;
        }
      } catch (fallbackErr) {
        console.warn("Camera fallback error:", fallbackErr);
        this.stopCameraStream();
        if (errorBox && errorText) {
          errorText.textContent = "Camera access unavailable or denied. Use Phone Camera or Gallery / Files to choose a product photo.";
          errorBox.style.display = "block";
        }
      }
    }
  },

  stopCameraStream() {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach(track => track.stop());
      this.cameraStream = null;
    }
    const video = document.getElementById("cameraVideoFeed");
    if (video) {
      video.srcObject = null;
    }
  },

  closeCameraModal() {
    this.stopCameraStream();
    App.closeModal("cameraViewfinderModal");
  },

  switchCameraFacing() {
    this.cameraFacingMode = this.cameraFacingMode === "environment" ? "user" : "environment";
    this.startCameraStream();
  },

  resetCameraUI() {
    const video = document.getElementById("cameraVideoFeed");
    const preview = document.getElementById("cameraSnapshotPreview");
    const liveControls = document.getElementById("cameraLiveControls");
    const reviewControls = document.getElementById("cameraReviewControls");
    const crosshairs = document.getElementById("cameraCrosshairs");
    const liveBadge = document.getElementById("cameraLiveBadge");

    if (video) video.style.display = "block";
    if (preview) {
      preview.style.display = "none";
      preview.src = "";
    }
    if (crosshairs) crosshairs.style.display = "block";
    if (liveBadge) liveBadge.style.display = "inline-flex";
    if (liveControls) liveControls.style.display = "flex";
    if (reviewControls) reviewControls.style.display = "none";
  },

  takeSnapshot() {
    const video = document.getElementById("cameraVideoFeed");
    const canvas = document.getElementById("cameraCanvas");
    const preview = document.getElementById("cameraSnapshotPreview");
    const liveControls = document.getElementById("cameraLiveControls");
    const reviewControls = document.getElementById("cameraReviewControls");
    const crosshairs = document.getElementById("cameraCrosshairs");
    const liveBadge = document.getElementById("cameraLiveBadge");

    if (!video || !canvas) return;
    if (!this.cameraStream || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
      App.showToast("Camera is not ready. Allow camera access or use Camera / File to select a photo.", "warning");
      return;
    }

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;

    const maxDim = 800;
    let targetWidth = width;
    let targetHeight = height;
    if (targetWidth > maxDim || targetHeight > maxDim) {
      if (targetWidth > targetHeight) {
        targetHeight = Math.round((targetHeight * maxDim) / targetWidth);
        targetWidth = maxDim;
      } else {
        targetWidth = Math.round((targetWidth * maxDim) / targetHeight);
        targetHeight = maxDim;
      }
    }

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

    const snapshotDataUrl = canvas.toDataURL("image/jpeg", 0.78);
    this.capturedSnapshotDataUrl = snapshotDataUrl;

    if (preview) {
      preview.src = snapshotDataUrl;
      preview.style.display = "block";
    }
    if (video) video.style.display = "none";
    if (crosshairs) crosshairs.style.display = "none";
    if (liveBadge) liveBadge.style.display = "none";
    if (liveControls) liveControls.style.display = "none";
    if (reviewControls) reviewControls.style.display = "flex";

    App.showToast("Photo captured! Tap 'Save & Use Photo' to apply to product.", "info");
  },

  retakeSnapshot() {
    this.capturedSnapshotDataUrl = null;
    this.resetCameraUI();
    const video = document.getElementById("cameraVideoFeed");
    if (video && (!video.srcObject || !video.srcObject.active)) {
      this.startCameraStream();
    }
  },

  saveAndApplySnapshot() {
    if (!this.capturedSnapshotDataUrl) return;

    const urlInput = document.getElementById("prodImageUrl");
    const preview = document.getElementById("prodImagePreview");

    if (urlInput) urlInput.value = this.capturedSnapshotDataUrl;
    if (preview) preview.src = this.capturedSnapshotDataUrl;
    this.cropSourceImage = null;
    this.cropSourceUrl = "";
    this.setImageSourceBadge("Camera", "fa-camera");

    this.closeCameraModal();
    App.showToast("Product photo saved! Ready to save to store catalog.", "success");
  },

  resetProductImage() {
    const defaultImg = "assets/images/watch.jpg";
    const urlInput = document.getElementById("prodImageUrl");
    const preview = document.getElementById("prodImagePreview");
    const badge = document.getElementById("prodImageSourceBadge");
    const preset = document.getElementById("prodPresetSelect");

    if (urlInput) urlInput.value = defaultImg;
    if (preview) preview.src = defaultImg;
    if (badge) badge.style.display = "none";
    if (preset) preset.value = "";
    this.capturedSnapshotDataUrl = null;
    this.cropSourceImage = null;
    this.cropSourceUrl = "";
    const cropButton = document.getElementById("prodCropImageBtn");
    if (cropButton) cropButton.disabled = false;

    App.showToast("Product image reset.", "info");
  },

  renderDashboardStats() {
    const orders = Storage.getOrders();
    const products = Storage.getProducts();

    const totalRevenue = orders.reduce((sum, ord) => sum + (ord.totalAmount || 0), 0);
    const totalOrdersCount = orders.length;
    const activeProductsCount = products.filter(p => p.status === "active").length;
    const lowStockCount = products.filter(p => p.stock > 0 && p.stock <= 5).length;
    const catalogValue = products.reduce((sum, p) => sum + (p.price * p.stock), 0);

    const revEl = document.getElementById("statTotalRevenue");
    const ordersEl = document.getElementById("statTotalOrders");
    const prodsEl = document.getElementById("statTotalProducts");
    const lowStockEl = document.getElementById("statLowStock");
    const catalogValEl = document.getElementById("statCatalogValue");

    if (revEl) revEl.textContent = Storage.formatPrice(totalRevenue);
    if (ordersEl) ordersEl.textContent = totalOrdersCount;
    if (prodsEl) prodsEl.textContent = activeProductsCount;
    if (lowStockEl) lowStockEl.textContent = lowStockCount;
    if (catalogValEl) catalogValEl.textContent = Storage.formatPrice(catalogValue);

    // Personalize store banner for the registered businessman
    const currentUser = Storage.getCurrentUser();
    if (currentUser && currentUser.role === "businessman") {
      const storeNameEl = document.querySelector(".merchant-store-name");
      const ownerNameEl = document.querySelector(".merchant-store-sub strong");
      if (storeNameEl) storeNameEl.textContent = currentUser.storeName || `${currentUser.name}'s Luxury Goods`;
      if (ownerNameEl) ownerNameEl.textContent = currentUser.name;
    }
  },

  showBusinessmanWelcome(user) {
    const banner = document.getElementById("businessmanWelcomeBanner");
    const nameEl = document.getElementById("welcomeMerchantName");
    if (banner) {
      if (nameEl) nameEl.textContent = (user && user.name) ? user.name : "Store Owner";
      banner.style.display = "flex";
      banner.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  },

  switchMerchantTab(tab) {
    this.currentTab = tab;
    const tabs = ["products", "orders", "messages", "analytics"];
    tabs.forEach(t => {
      const panel = document.getElementById(`merchantTabPanel-${t}`);
      const btn = document.getElementById(`merchantTabBtn-${t}`);
      if (panel) panel.style.display = (t === tab) ? "block" : "none";
      if (btn) {
        if (t === tab) btn.classList.add("active");
        else btn.classList.remove("active");
      }
    });

    if (tab === "orders") this.renderOrdersTable();
    if (tab === "products") this.renderProductsTable();
    if (tab === "messages") this.loadMessages();
  },

  async loadMessages() {
    const list = document.getElementById("merchantMessagesList");
    const status = document.getElementById("merchantMessagesStatus");
    if (!list || !status) return;

    status.textContent = "Loading customer messages...";
    list.innerHTML = "";

    try {
      const response = await fetch("backend/messages.php?action=inbox", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !Array.isArray(result.messages)) {
        throw new Error(result.error || "Could not load customer messages.");
      }

      this.messages = result.messages;
      status.textContent = "";
      this.renderMessages();
    } catch (error) {
      this.messages = [];
      status.textContent = error.message || "Could not load customer messages.";
      App.showToast(status.textContent, "error");
    }
  },

  renderMessages() {
    const list = document.getElementById("merchantMessagesList");
    const count = document.getElementById("merchantMessagesCount");
    if (!list) return;

    if (count) count.textContent = String(this.messages.length);
    if (this.messages.length === 0) {
      list.innerHTML = '<div class="merchant-messages-empty">No customer messages yet.</div>';
      return;
    }

    const escapeHtml = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

    list.innerHTML = this.messages.map(message => {
      const messageId = Number(message.id);
      const createdAt = new Date(String(message.created_at || "").replace(" ", "T"));
      const dateLabel = Number.isNaN(createdAt.getTime()) ? "" : createdAt.toLocaleString();
      const messageBody = escapeHtml(message.message_body).replace(/\r?\n/g, "<br>");

      return `
        <article class="merchant-message-card">
          <div class="merchant-message-header">
            <div>
              <h4>${escapeHtml(message.customer_name)}</h4>
              <a href="mailto:${escapeHtml(message.customer_email)}">${escapeHtml(message.customer_email)}</a>
              ${message.customer_phone ? `<span>${escapeHtml(message.customer_phone)}</span>` : ""}
            </div>
            <time>${escapeHtml(dateLabel)}</time>
          </div>
          <h5>${escapeHtml(message.subject)}</h5>
          <p class="merchant-message-body">${messageBody}</p>
          <form class="merchant-message-reply-form" data-message-id="${messageId}">
            <label>
              <span>Reply to ${escapeHtml(message.customer_name)}</span>
              <textarea name="reply" rows="3" maxlength="2000" placeholder="Write your reply..." required></textarea>
            </label>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-reply me-1"></i> Reply by Email
            </button>
          </form>
        </article>
      `;
    }).join("");
  },

  replyToMessage(form, event) {
    event.preventDefault();
    const messageId = Number(form.dataset.messageId);
    const message = this.messages.find(item => Number(item.id) === messageId);
    const reply = String(new FormData(form).get("reply") || "").trim();

    if (!message) {
      App.showToast("This customer message is no longer available. Refresh the inbox and try again.", "error");
      return;
    }
    if (!reply) {
      App.showToast("Write a reply before sending.", "warning");
      return;
    }

    const subject = `Re: ${message.subject} — AuraCommerce`;
    const body = `Hello ${message.customer_name},\n\n${reply}\n\nKind regards,\nAuraCommerce`;
    window.location.href = `mailto:${encodeURIComponent(message.customer_email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    App.showToast("Your email app will open with the reply. Send it there to deliver the message.", "info");
  },

  renderProductsTable() {
    const tbody = document.getElementById("merchantProductsTableBody");
    if (!tbody) return;

    let products = Storage.getProducts();

    // Filter by search
    if (this.searchQuery) {
      products = products.filter(p => 
        p.title.toLowerCase().includes(this.searchQuery) ||
        p.category.toLowerCase().includes(this.searchQuery)
      );
    }

    // Filter by category
    if (this.categoryFilter !== "All") {
      products = products.filter(p => p.category === this.categoryFilter);
    }

    if (products.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted">
            <i class="fa-solid fa-box-open me-2"></i> No products in inventory match the criteria.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = products.map(prod => `
      <tr class="merchant-table-row ${prod.status === 'paused' ? 'row-paused' : ''}">
        <td>
          <div class="table-product-thumb">
            <img src="${prod.image}" alt="${prod.title}">
          </div>
        </td>
        <td>
          <div class="table-product-name">
            <strong>${prod.title}</strong>
            <span class="table-product-badge">${prod.badge || 'Standard'}</span>
          </div>
        </td>
        <td><span class="badge badge-cat">${prod.category}</span></td>
        <td>
          <span class="fw-bold">${Storage.formatPrice(prod.price)}</span>
          ${prod.originalPrice > prod.price ? `<br><small class="text-muted text-decoration-line-through">${Storage.formatPrice(prod.originalPrice)}</small>` : ''}
        </td>
        <td>
          <span class="stock-pill ${prod.stock === 0 ? 'stock-empty' : (prod.stock <= 5 ? 'stock-alert' : 'stock-ok')}">
            ${prod.stock} in stock
          </span>
        </td>
        <td>
          <button class="status-toggle-btn ${prod.status === 'active' ? 'active' : 'paused'}" 
                  onclick="Merchant.toggleStatus('${prod.id}')" 
                  title="Click to toggle status">
            <i class="fa-solid ${prod.status === 'active' ? 'fa-circle-check' : 'fa-circle-pause'}"></i>
            <span>${prod.status === 'active' ? 'Active' : 'Paused'}</span>
          </button>
        </td>
        <td>
          <div class="table-actions">
            <button class="btn-icon edit" onclick="Merchant.openEditProductModal('${prod.id}')" title="Edit Product">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button class="btn-icon delete" onclick="Merchant.confirmDeleteProduct('${prod.id}')" title="Delete Product">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join("");
  },

  renderOrdersTable() {
    const tbody = document.getElementById("merchantOrdersTableBody");
    if (!tbody) return;

    const orders = Storage.getOrders();

    if (orders.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted">
            <i class="fa-solid fa-receipt me-2"></i> No customer orders received yet.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = orders.map(ord => {
      const itemsCount = ord.items.reduce((sum, i) => sum + i.quantity, 0);
      const dateStr = new Date(ord.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

      let statusClass = "badge-status-processing";
      if (ord.status === "Shipped") statusClass = "badge-status-shipped";
      if (ord.status === "Delivered") statusClass = "badge-status-delivered";
      if (ord.status === "Cancelled") statusClass = "badge-status-cancelled";

      return `
        <tr class="merchant-table-row">
          <td><strong class="text-gold">${ord.id}</strong></td>
          <td>
            <strong>${ord.customerName}</strong>
            <br><small class="text-muted">${ord.customerEmail}</small>
          </td>
          <td>
            <span title="${ord.items.map(i => `${i.quantity}x ${i.title}`).join(', ')}">
              ${itemsCount} item${itemsCount > 1 ? 's' : ''} (${ord.items[0].title.substring(0, 22)}...)
            </span>
          </td>
          <td><strong>${Storage.formatPrice(ord.totalAmount)}</strong></td>
          <td><small>${dateStr}</small></td>
          <td>
            <select class="order-status-select ${statusClass}" onchange="Merchant.changeOrderStatus('${ord.id}', this.value)">
              <option value="Processing" ${ord.status === 'Processing' ? 'selected' : ''}>⏳ Processing</option>
              <option value="Shipped" ${ord.status === 'Shipped' ? 'selected' : ''}>🚀 Shipped</option>
              <option value="Delivered" ${ord.status === 'Delivered' ? 'selected' : ''}>✅ Delivered</option>
              <option value="Cancelled" ${ord.status === 'Cancelled' ? 'selected' : ''}>❌ Cancelled</option>
            </select>
          </td>
          <td>
            <button class="btn-icon view" onclick="Merchant.viewOrderDetails('${ord.id}')" title="Order Details">
              <i class="fa-regular fa-eye"></i>
            </button>
          </td>
        </tr>
      `;
    }).join("");
  },

  changeOrderStatus(orderId, newStatus) {
    Storage.updateOrderStatus(orderId, newStatus);
    App.showToast(`Order ${orderId} status updated to: ${newStatus}`, "success");
    this.renderOrdersTable();
  },

  updateCategoryOptions() {
    const products = Storage.getProducts();
    const categoriesSet = new Set([
      "Watches", "Audio", "Leather Goods", "Fragrance", "Accessories", "High-Jewelry",
      "Footwear & Shoes", "Apparel & Clothing", "Electronics", "Beauty & Cosmetics", "Home & Living"
    ]);

    products.forEach(p => {
      if (p.category && p.category.trim()) {
        categoriesSet.add(p.category.trim());
      }
    });

    // Populate datalist for Add/Edit Product category input
    const datalist = document.getElementById("categoryOptionsList");
    if (datalist) {
      datalist.innerHTML = Array.from(categoriesSet).map(cat => `<option value="${cat}">`).join("");
    }

    // Populate merchant table category filter select
    const catSelect = document.getElementById("merchantCategoryFilter");
    if (catSelect) {
      const currentVal = this.categoryFilter || "All";
      catSelect.innerHTML = `<option value="All">All Categories</option>` +
        Array.from(categoriesSet).map(cat => `<option value="${cat}" ${cat === currentVal ? "selected" : ""}>${cat}</option>`).join("");
    }
  },

  openAddProductModal() {
    const user = Storage.getCurrentUser();
    if (!user) {
      App.showToast("🔒 Access Denied: You must register and log in as a Store Owner before adding products.", "warning");
      App.openAuthModal("login");
      return;
    }
    if (user.role !== "businessman") {
      App.showToast("👑 Adding products is restricted to registered Businessman accounts.", "warning");
      return;
    }

    this.editingProductId = null;
    this.updateCategoryOptions();
    document.getElementById("merchantModalTitle").innerHTML = `<i class="fa-solid fa-plus-circle me-2"></i> Add New Product to Store`;
    document.getElementById("merchantProductForm").reset();
    document.getElementById("prodPresetSelect").value = "";
    document.getElementById("prodImageUrl").value = "assets/images/watch.jpg";
    this.cropSourceImage = null;
    this.cropSourceUrl = "";
    this.capturedSnapshotDataUrl = null;
    const cropButton = document.getElementById("prodCropImageBtn");
    if (cropButton) cropButton.disabled = false;
    this.previewProductImage("assets/images/watch.jpg");
    const badge = document.getElementById("prodImageSourceBadge");
    if (badge) badge.style.display = "none";
    App.openModal("merchantProductModal");
  },

  openEditProductModal(productId) {
    const user = Storage.getCurrentUser();
    if (!user || user.role !== "businessman") {
      App.showToast("🔒 Access Denied: Only store owners can edit products.", "warning");
      return;
    }

    const prod = Storage.getProductById(productId);
    if (!prod) return;

    this.editingProductId = productId;
    this.updateCategoryOptions();
    document.getElementById("merchantModalTitle").innerHTML = `<i class="fa-solid fa-pen-to-square me-2"></i> Edit Product Details`;
    
    document.getElementById("prodTitle").value = prod.title;
    document.getElementById("prodCategory").value = prod.category;
    document.getElementById("prodPrice").value = prod.price;
    document.getElementById("prodOriginalPrice").value = prod.originalPrice || "";
    document.getElementById("prodStock").value = prod.stock;
    document.getElementById("prodBadge").value = prod.badge || "";
    document.getElementById("prodImageUrl").value = prod.image;
    document.getElementById("prodDescription").value = prod.description;
    this.cropSourceImage = null;
    this.cropSourceUrl = "";
    const cropButton = document.getElementById("prodCropImageBtn");
    if (cropButton) cropButton.disabled = !prod.image;
    
    this.previewProductImage(prod.image);
    const badge = document.getElementById("prodImageSourceBadge");
    if (badge) badge.style.display = (prod.image && prod.image.startsWith("data:")) ? "inline-flex" : "none";
    App.openModal("merchantProductModal");
  },

  async saveProductForm() {
    const title = document.getElementById("prodTitle").value.trim();
    const category = document.getElementById("prodCategory").value.trim();
    const price = parseFloat(document.getElementById("prodPrice").value);
    const origPriceVal = document.getElementById("prodOriginalPrice").value;
    const originalPrice = origPriceVal ? parseFloat(origPriceVal) : null;
    const stock = parseInt(document.getElementById("prodStock").value) || 0;
    const badge = document.getElementById("prodBadge").value.trim();
    const image = document.getElementById("prodImageUrl").value.trim() || "assets/images/watch.jpg";
    const description = document.getElementById("prodDescription").value.trim();

    const submitBtn = document.querySelector("#merchantProductForm button[type='submit']");
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : "";

    if (!title || !category || isNaN(price) || price < 0) {
      App.showToast("Please provide a product title, category, and valid price.", "error");
      return;
    }

    const productPayload = {
      title,
      category,
      price,
      originalPrice: (originalPrice && originalPrice > price) ? originalPrice : price,
      stock,
      badge,
      image,
      description
    };

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin me-2"></i> <span>Saving to Database...</span>`;
      }

      if (this.editingProductId) {
        productPayload.id = this.editingProductId;
      }

      const res = await Storage.saveProduct(productPayload);
      if (res && res.success === false) {
        App.showToast(res.message || "Failed to record in database.", "error");
      } else {
        App.showToast(this.editingProductId ? `Updated "${title}" in live database!` : `Created new product "${title}" in live database!`, "success");
      }

      App.closeModal("merchantProductModal");
      this.renderProductsTable();
    } catch (err) {
      App.showToast("Failed to save product to database.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  },

  async toggleStatus(productId) {
    const newStatus = await Storage.toggleProductStatus(productId);
    App.showToast(`Product status toggled to: ${newStatus.toUpperCase()}`, "info");
    this.renderProductsTable();
  },

  async confirmDeleteProduct(productId) {
    const prod = Storage.getProductById(productId);
    if (!prod) return;

    if (confirm(`Are you sure you want to remove "${prod.title}" from your catalog?`)) {
      await Storage.deleteProduct(productId);
      App.showToast(`Product removed from catalog and database.`, "info");
      this.renderProductsTable();
    }
  },

  viewOrderDetails(orderId) {
    const orders = Storage.getOrders();
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    Cart.showOrderConfirmation(order);
  }
};
