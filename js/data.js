/**
 * AuraCommerce - Initial Data Store
 * Default dataset exclusively in Kenyan Shillings (KSh) & Lipa na M-PESA
 */

const INITIAL_DATA = {
  products: [
    {
      id: "prod-101",
      title: "Chronos Regalia Automatic Watch",
      category: "Watches",
      price: 188500.00,
      originalPrice: 234000.00,
      rating: 4.9,
      reviewsCount: 128,
      stock: 8,
      status: "active",
      badge: "Bestseller",
      image: "assets/images/watch.jpg",
      description: "Swiss-engineered mechanical automatic movement encased in polished 18k rose gold bezel. Features an anti-reflective double-domed sapphire crystal face, genuine alligator leather strap, 100m water resistance, and an open exhibition caseback displaying the 28,800 vph escapement.",
      specs: {
        "Case Material": "18k Rose Gold & 316L Stainless Steel",
        "Movement": "Automatic Calibre AC-89",
        "Power Reserve": "48 Hours",
        "Strap": "Hand-stitched Alligator Leather",
        "Water Resistance": "10 ATM (100 Meters)"
      },
      createdAt: "2026-09-15T10:00:00Z"
    },
    {
      id: "prod-102",
      title: "Aura Sonics H1 Pro Wireless Headphones",
      category: "Audio",
      price: 49400.00,
      originalPrice: 58500.00,
      rating: 4.8,
      reviewsCount: 94,
      stock: 15,
      status: "active",
      badge: "Featured",
      image: "assets/images/headphones.jpg",
      description: "Audiophile-grade studio headphones featuring 50mm custom planar magnetic drivers, adaptive hybrid active noise cancellation, and warm brushed copper trim. Delivers lossless 24-bit/192kHz Bluetooth streaming with an ultra-plush memory foam headband for fatigue-free listening.",
      specs: {
        "Driver Size": "50mm Custom Planar Magnetic",
        "Battery Life": "42 Hours (ANC On)",
        "Connectivity": "Bluetooth 5.4 + 3.5mm Lossless DAC",
        "Noise Cancellation": "Hybrid Multi-Mic Adaptive ANC",
        "Weight": "285g"
      },
      createdAt: "2026-09-18T14:30:00Z"
    },
    {
      id: "prod-103",
      title: "L'Artigiano Executive Cognac Briefcase",
      category: "Leather Goods",
      price: 67600.00,
      originalPrice: 80600.00,
      rating: 5.0,
      reviewsCount: 62,
      stock: 6,
      status: "active",
      badge: "Handcrafted",
      image: "assets/images/briefcase.jpg",
      description: "Mastercrafted in Tuscany by master artisans utilizing full-grain vegetable-tanned Italian calfskin leather. Accented with brushed antique brass triple-combination hardware, organized dual gusset compartments, and a protective micro-suede lined 16-inch laptop pocket.",
      specs: {
        "Leather Type": "Full-grain Italian Vegetable-Tanned Calfskin",
        "Hardware": "Solid Brushed Brass Triple Tumbler Locks",
        "Dimensions": "42cm x 31cm x 12cm",
        "Laptop Sleeve": "Fits up to 16\" MacBook Pro / Workstation",
        "Origin": "Florence, Italy"
      },
      createdAt: "2026-09-22T08:15:00Z"
    },
    {
      id: "prod-104",
      title: "Aurora Nocturna Artisan Perfume (100ml)",
      category: "Fragrance",
      price: 31200.00,
      originalPrice: 37700.00,
      rating: 4.9,
      reviewsCount: 88,
      stock: 12,
      status: "active",
      badge: "Trending",
      image: "assets/images/perfume.jpg",
      description: "An intoxicating haute perfumery blend opening with smoky Bourbon vanilla and night-blooming white jasmine, transitioning into rich heart notes of golden amber resin, spiced cardamon, and ancient Mysore sandalwood. Housed in a hand-carved crystal flacon crowned with a baroque gold cap.",
      specs: {
        "Concentration": "Extrait de Parfum (32% Oil Concentration)",
        "Volume": "100ml / 3.4 fl. oz",
        "Top Notes": "Smoked Vanilla, Italian Bergamot",
        "Heart Notes": "Night-Blooming Jasmine, Amber Resin",
        "Base Notes": "Mysore Sandalwood, Agarwood, Tonka Bean"
      },
      createdAt: "2026-09-28T16:45:00Z"
    },
    {
      id: "prod-105",
      title: "Vanguard Titanium Polarized Aviators",
      category: "Accessories",
      price: 38350.00,
      originalPrice: 44200.00,
      rating: 4.7,
      reviewsCount: 73,
      stock: 20,
      status: "active",
      badge: "New Arrival",
      image: "assets/images/sunglasses.jpg",
      description: "Aerospace-engineered Japanese beta-titanium frames engineered for extreme featherlight comfort and indestructible strength. Equipped with multi-layered polarized mineral crystal lenses that deliver 100% UVA/UVB protection and crisp high-contrast visual clarity.",
      specs: {
        "Frame": "Japanese Beta-Titanium with Matte Gold Accents",
        "Lens": "Polarized Mineral Glass UV400",
        "Hinges": "Five-Barrel Micro-Engineered Titanium Screws",
        "Weight": "Only 18.5 grams",
        "Case": "Includes Hand-Stitched Magnetic Leather Sleeve"
      },
      createdAt: "2026-10-02T11:20:00Z"
    },
    {
      id: "prod-106",
      title: "Aethelgard Damascus Steel Fountain Pen",
      category: "Accessories",
      price: 25350.00,
      originalPrice: 32500.00,
      rating: 4.9,
      reviewsCount: 51,
      stock: 9,
      status: "active",
      badge: "Artisan Pick",
      image: "assets/images/pen.jpg",
      description: "Forged from 256 layers of folded Damascus steel displaying an organic ripple pattern, combined with an African blackwood barrel and an 18K solid gold nib hand-ground for silky effortless cursive flow. Delivered in a velvet-lined walnut presentation box with ink converter.",
      specs: {
        "Nib": "18K Solid Gold (Medium Point)",
        "Barrel": "256-Layer Pattern-Welded Damascus Steel & Blackwood",
        "Filling System": "Piston Ink Converter & Standard International Cartridges",
        "Packaging": "Solid Walnut Presentation Chest with Brass Hinges",
        "Length / Weight": "142mm / 48g"
      },
      createdAt: "2026-10-05T09:00:00Z"
    }
  ],

  users: [
    {
      id: "user-merchant-1",
      name: "Alexander Vance",
      email: "businessman@aura.com",
      password: "admin123",
      role: "businessman",
      storeName: "Vance Luxury Haute Goods",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
      joinedAt: "2026-01-10"
    },
    {
      id: "user-customer-1",
      name: "Sophia Laurent",
      email: "customer@aura.com",
      password: "customer123",
      role: "customer",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80",
      joinedAt: "2026-03-12"
    }
  ],

  orders: [],

  coupons: {
    "AURA20": { discountPercent: 20, description: "VIP 20% Off Entire Order" },
    "WELCOME10": { discountPercent: 10, description: "10% Welcome Discount" },
    "FREESHIP": { discountPercent: 0, freeShipping: true, description: "Free White-Glove Shipping" }
  },

  categories: ["All", "Watches", "Audio", "Leather Goods", "Fragrance", "Accessories"],

  imagePresets: [
    { label: "Luxury Chronograph Watch", url: "assets/images/watch.jpg" },
    { label: "Planar Wireless Headphones", url: "assets/images/headphones.jpg" },
    { label: "Italian Leather Briefcase", url: "assets/images/briefcase.jpg" },
    { label: "Artisan Crystal Perfume", url: "assets/images/perfume.jpg" },
    { label: "Titanium Aviator Sunglasses", url: "assets/images/sunglasses.jpg" },
    { label: "Damascus Steel Fountain Pen", url: "assets/images/pen.jpg" }
  ],

  users: [
    {
      id: "user-merchant-1",
      name: "Alexander Vance",
      email: "businessman@aura.com",
      role: "businessman",
      storeName: "Vance Luxury Haute Goods",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
      joinedAt: "2026-09-01T08:00:00Z"
    },
    {
      id: "user-customer-1",
      name: "Eleanor Dupont",
      email: "customer@aura.com",
      role: "customer",
      storeName: "",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
      joinedAt: "2026-09-10T11:20:00Z"
    }
  ]
};
