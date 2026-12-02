/**
 * AuraCommerce - Storefront Controller
 * Manages product discovery, filtering, search, and quick view
 */

const Store = {
  currentCategory: "All",
  searchQuery: "",
  sortBy: "featured",
  maxPrice: 300000,
  activeQuickViewProduct: null,

  init() {
    this.renderCategories();
    this.renderProducts();
    this.bindEvents();
  },

  bindEvents() {
    // Listen for product database updates (e.g., when businessman edits/adds an item)
    window.addEventListener("aura:products_changed", () => {
      this.renderProducts();
      this.renderCategories();
    });

    // Listen for currency updates
    window.addEventListener("aura:currency_changed", () => {
      this.renderProducts();
      if (this.activeQuickViewProduct) {
        this.openQuickView(this.activeQuickViewProduct.id);
      }
    });

    // Search input
    const searchInput = document.getElementById("storeSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this.renderProducts();
      });
    }

    // Sort selector
    const sortSelect = document.getElementById("storeSortSelect");
    if (sortSelect) {
      sortSelect.addEventListener("change", (e) => {
        this.sortBy = e.target.value;
        this.renderProducts();
      });
    }

    // Price range slider
    const priceRange = document.getElementById("priceRangeSlider");
    const priceDisplay = document.getElementById("priceRangeValue");
    if (priceRange && priceDisplay) {
      priceRange.addEventListener("input", (e) => {
        this.maxPrice = Number(e.target.value);
        priceDisplay.textContent = Storage.formatPrice(this.maxPrice);
        this.renderProducts();
      });
    }

    // Currency selector
    const currencySelect = document.getElementById("currencySelector");
    if (currencySelect) {
      currencySelect.value = Storage.getCurrency();
      currencySelect.addEventListener("change", (e) => {
        Storage.setCurrency(e.target.value);
      });
    }
  },

  renderCategories() {
    const container = document.getElementById("categoryPillsContainer");
    if (!container) return;

    const products = Storage.getProducts();
    const categories = ["All"];
    products.forEach(p => {
      if (p.category && !categories.includes(p.category)) {
        categories.push(p.category);
      }
    });

    container.innerHTML = categories.map(cat => {
      const count = cat === "All" ? products.length : products.filter(p => p.category === cat).length;
      const isActive = this.currentCategory === cat ? "active" : "";
      return `
        <button class="cat-pill ${isActive}" onclick="Store.selectCategory('${cat}')">
          <span>${cat}</span>
          <span class="cat-count">${count}</span>
        </button>
      `;
    }).join("");
  },

  selectCategory(category) {
    this.currentCategory = category;
    this.renderCategories();
    this.renderProducts();
  },

  getFilteredProducts() {
    let products = Storage.getProducts().filter(p => p.status === "active");

    // Category filter
    if (this.currentCategory !== "All") {
      products = products.filter(p => p.category === this.currentCategory);
    }

    // Search query
    if (this.searchQuery) {
      products = products.filter(p => {
        const titleMatch = p.title.toLowerCase().includes(this.searchQuery);
        const descMatch = p.description.toLowerCase().includes(this.searchQuery);
        const catMatch = p.category.toLowerCase().includes(this.searchQuery);
        return titleMatch || descMatch || catMatch;
      });
    }

    // Max price filter
    products = products.filter(p => p.price <= this.maxPrice);

    // Sorting
    switch (this.sortBy) {
      case "price-low":
        products.sort((a, b) => a.price - b.price);
        break;
      case "price-high":
        products.sort((a, b) => b.price - a.price);
        break;
      case "rating":
        products.sort((a, b) => b.rating - a.rating);
        break;
      case "newest":
        products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      default: // 'featured'
        break;
    }

    return products;
  },

  renderProducts() {
    const grid = document.getElementById("productGridContainer");
    const countEl = document.getElementById("storeProductCount");
    if (!grid) return;

    const products = this.getFilteredProducts();
    const wishlist = Storage.getWishlist();

    if (countEl) {
      countEl.textContent = `${products.length} product${products.length === 1 ? '' : 's'} available`;
    }

    if (products.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="fa-solid fa-box-open"></i></div>
          <h3>No matching luxury pieces found</h3>
          <p>Try refining your search terms, resetting price filters, or choosing a different category.</p>
          <button class="btn btn-secondary" onclick="Store.resetFilters()">Reset All Filters</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = products.map(prod => {
      const isWishlisted = wishlist.includes(prod.id);
      const discount = prod.originalPrice && prod.originalPrice > prod.price 
        ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100) 
        : 0;

      const isOutOfStock = prod.stock <= 0;
      const isLowStock = prod.stock > 0 && prod.stock <= 5;

      return `
        <div class="product-card" data-id="${prod.id}">
          <div class="product-image-wrap">
            <img src="${prod.image}" alt="${prod.title}" loading="lazy" class="product-img">
            
            <div class="product-badges">
              ${prod.badge ? `<span class="badge badge-primary">${prod.badge}</span>` : ''}
              ${discount > 0 ? `<span class="badge badge-sale">-${discount}%</span>` : ''}
              ${isOutOfStock ? `<span class="badge badge-danger">Out of Stock</span>` : ''}
              ${isLowStock ? `<span class="badge badge-warning">Only ${prod.stock} Left</span>` : ''}
            </div>

            <div class="product-actions-overlay">
              <button class="action-btn" title="Quick View" onclick="Store.openQuickView('${prod.id}')">
                <i class="fa-regular fa-eye"></i>
              </button>
              <button class="action-btn ${isWishlisted ? 'active' : ''}" title="Wishlist" onclick="Store.toggleWishlist('${prod.id}')">
                <i class="${isWishlisted ? 'fa-solid fa-heart' : 'fa-regular fa-heart'}"></i>
              </button>
            </div>
          </div>

          <div class="product-info">
            <div class="product-meta">
              <span class="product-cat">${prod.category}</span>
              <div class="product-rating">
                <i class="fa-solid fa-star"></i>
                <span>${prod.rating.toFixed(1)}</span>
                <span class="reviews-count">(${prod.reviewsCount})</span>
              </div>
            </div>

            <h3 class="product-title" onclick="Store.openQuickView('${prod.id}')" title="${prod.title}">
              ${prod.title}
            </h3>

            <div class="product-price-row">
              <div class="price-box">
                <span class="current-price">${Storage.formatPrice(prod.price)}</span>
                ${prod.originalPrice > prod.price ? `<span class="original-price">${Storage.formatPrice(prod.originalPrice)}</span>` : ''}
              </div>

              <button class="btn btn-cart-add ${isOutOfStock ? 'disabled' : ''}" 
                      ${isOutOfStock ? 'disabled' : ''} 
                      onclick="Cart.addItem('${prod.id}', 1, event)">
                <i class="fa-solid fa-bag-shopping"></i>
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  },

  resetFilters() {
    this.currentCategory = "All";
    this.searchQuery = "";
    this.sortBy = "featured";
    this.maxPrice = 300000;

    const searchInput = document.getElementById("storeSearchInput");
    if (searchInput) searchInput.value = "";

    const sortSelect = document.getElementById("storeSortSelect");
    if (sortSelect) sortSelect.value = "featured";

    const priceRange = document.getElementById("priceRangeSlider");
    const priceDisplay = document.getElementById("priceRangeValue");
    if (priceRange) priceRange.value = 300000;
    if (priceDisplay) priceDisplay.textContent = Storage.formatPrice(300000);

    this.renderCategories();
    this.renderProducts();
  },

  toggleWishlist(productId) {
    const isAdded = Storage.toggleWishlist(productId);
    const prod = Storage.getProductById(productId);
    const title = prod ? prod.title : "Product";

    if (isAdded) {
      App.showToast(`Added "${title}" to your wishlist!`, "success");
    } else {
      App.showToast(`Removed from your wishlist.`, "info");
    }

    this.renderProducts();
    this.updateWishlistBadge();
  },

  updateWishlistBadge() {
    const badge = document.getElementById("navWishlistCount");
    if (badge) {
      const count = Storage.getWishlist().length;
      badge.textContent = count;
      badge.style.display = count > 0 ? "inline-flex" : "none";
    }
  },

  openQuickView(productId) {
    const product = Storage.getProductById(productId);
    if (!product) return;

    this.activeQuickViewProduct = product;
    const modal = document.getElementById("quickViewModal");
    if (!modal) return;

    document.getElementById("qvImage").src = product.image;
    document.getElementById("qvCategory").textContent = product.category;
    document.getElementById("qvTitle").textContent = product.title;
    document.getElementById("qvPrice").textContent = Storage.formatPrice(product.price);
    
    const origPriceEl = document.getElementById("qvOrigPrice");
    if (product.originalPrice > product.price) {
      origPriceEl.style.display = "inline";
      origPriceEl.textContent = Storage.formatPrice(product.originalPrice);
    } else {
      origPriceEl.style.display = "none";
    }

    document.getElementById("qvRating").textContent = product.rating.toFixed(1);
    document.getElementById("qvReviews").textContent = `(${product.reviewsCount} customer reviews)`;
    document.getElementById("qvDescription").textContent = product.description;

    const stockEl = document.getElementById("qvStockBadge");
    if (product.stock > 5) {
      stockEl.textContent = `In Stock (${product.stock} units)`;
      stockEl.className = "stock-status in-stock";
    } else if (product.stock > 0) {
      stockEl.textContent = `Low Stock (${product.stock} units left)`;
      stockEl.className = "stock-status low-stock";
    } else {
      stockEl.textContent = "Sold Out";
      stockEl.className = "stock-status out-of-stock";
    }

    // Specifications
    const specsContainer = document.getElementById("qvSpecsContainer");
    if (specsContainer && product.specs) {
      specsContainer.innerHTML = Object.entries(product.specs).map(([key, val]) => `
        <div class="spec-item">
          <span class="spec-label">${key}</span>
          <span class="spec-val">${val}</span>
        </div>
      `).join("");
    }

    // Quantity reset
    const qtyInput = document.getElementById("qvQuantity");
    if (qtyInput) {
      qtyInput.value = 1;
      qtyInput.max = product.stock;
    }

    // Add to cart button binding
    const addBtn = document.getElementById("qvAddToCartBtn");
    if (addBtn) {
      addBtn.disabled = product.stock <= 0;
      addBtn.onclick = () => {
        const qty = parseInt(qtyInput.value) || 1;
        Cart.addItem(product.id, qty);
        App.closeModal("quickViewModal");
      };
    }

    // Buy now button binding
    const buyBtn = document.getElementById("qvBuyNowBtn");
    if (buyBtn) {
      buyBtn.disabled = product.stock <= 0;
      buyBtn.onclick = () => {
        const qty = parseInt(qtyInput.value) || 1;
        const added = Cart.addItem(product.id, qty);
        App.closeModal("quickViewModal");
        if (added) Cart.openCheckout();
      };
    }

    App.openModal("quickViewModal");
  }
};
