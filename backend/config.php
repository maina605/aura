<?php
/**
 * AuraCommerce - Database & API Configuration
 * Supports Local Development (Laragon) and Free Hosting (InfinityFree)
 */

// -----------------------------------------------------------------------------
// 1. Cross-Origin (CORS) & Content Security Headers
// -----------------------------------------------------------------------------
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Content-Type: application/json; charset=UTF-8");

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// -----------------------------------------------------------------------------
// 2. Database Credentials
// -----------------------------------------------------------------------------
$isLocalhost = in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'])
            || (isset($_SERVER['HTTP_HOST']) && (
                strpos($_SERVER['HTTP_HOST'], 'localhost') !== false || 
                strpos($_SERVER['HTTP_HOST'], '127.0.0.1') !== false
            ));

$credsFile = __DIR__ . '/db_credentials.json';
$customCreds = file_exists($credsFile) ? json_decode(file_get_contents($credsFile), true) : [];

if ($isLocalhost) {
    // Laragon / Localhost Defaults
    define('DB_HOST', '127.0.0.1');
    define('DB_PORT', '3306');
    define('DB_NAME', 'auracommerce_db');
    define('DB_USER', 'root');
    define('DB_PASS', '');
} elseif (!empty($customCreds['host']) && !empty($customCreds['dbname']) && !empty($customCreds['user'])) {
    // Custom configured credentials from setup installer
    define('DB_HOST', $customCreds['host']);
    define('DB_PORT', !empty($customCreds['port']) ? $customCreds['port'] : '3306');
    define('DB_NAME', $customCreds['dbname']);
    define('DB_USER', $customCreds['user']);
    define('DB_PASS', $customCreds['pass'] ?? '');
} else {
    // -------------------------------------------------------------------------
    // InfinityFree MySQL Details
    // Find these in your InfinityFree cPanel -> MySQL Databases
    // -------------------------------------------------------------------------
    define('DB_HOST', getenv('DB_HOST') ?: '');
    define('DB_PORT', getenv('DB_PORT') ?: '3306');
    define('DB_NAME', getenv('DB_NAME') ?: '');
    define('DB_USER', getenv('DB_USER') ?: '');
    define('DB_PASS', getenv('DB_PASS') ?: '');
}

// -----------------------------------------------------------------------------
// PayHero Kenya M-PESA Integration Config
// -----------------------------------------------------------------------------
define('PAYHERO_API_USERNAME', getenv('PAYHERO_API_USERNAME') ?: '');
define('PAYHERO_API_PASSWORD', getenv('PAYHERO_API_PASSWORD') ?: '');
define('PAYHERO_ACCOUNT_ID', (int)(getenv('PAYHERO_ACCOUNT_ID') ?: 13403));
define('PAYHERO_CHANNEL_ID', (int)(getenv('PAYHERO_CHANNEL_ID') ?: 14445));
define('PAYHERO_SHORT_CODE', '790795');
define('PAYHERO_BASIC_AUTH', getenv('PAYHERO_BASIC_AUTH') ?: '');
define('PAYHERO_API_URL', 'https://backend.payhero.co.ke/api/v2');

// -----------------------------------------------------------------------------
// Google Apps Script Gmail Password Recovery Dispatcher
// -----------------------------------------------------------------------------
define('GAS_EMAIL_WEBAPP_URL', getenv('GAS_EMAIL_WEBAPP_URL') ?: '');

// Google Identity Services Web Client ID (public identifier; never put a client secret here)
define('GOOGLE_OAUTH_CLIENT_ID', getenv('GOOGLE_OAUTH_CLIENT_ID') ?: '');

// -----------------------------------------------------------------------------
// 3. Database Connection Helper (PDO) with Self-Healing Auto-Table Initialization
// -----------------------------------------------------------------------------
function getDb($throwException = false) {
    static $pdo = null;
    if ($pdo === null) {
        $candidateHosts = [DB_HOST];
        if (preg_match('/^(sql\d+)\.(infinityfree\.com|byetcluster\.com|epizy\.com)$/i', DB_HOST, $m)) {
            $prefix = $m[1];
            $candidateHosts = [
                "{$prefix}.byetcluster.com",
                "{$prefix}.epizy.com",
                "{$prefix}.infinityfree.com"
            ];
            $candidateHosts = array_values(array_unique(array_merge([DB_HOST], $candidateHosts)));
        }

        $lastException = null;
        foreach ($candidateHosts as $host) {
            try {
                $dsn = "mysql:host=" . $host . ";port=" . DB_PORT . ";dbname=" . DB_NAME . ";charset=utf8mb4";
                $options = [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES   => false,
                    PDO::ATTR_TIMEOUT            => 5,
                ];
                $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
                ensureTablesExist($pdo, false);
                $lastException = null;
                break;
            } catch (PDOException $e) {
                $lastException = $e;
            }
        }

        if ($pdo === null && $lastException) {
            if ($throwException) {
                throw $lastException;
            }
            jsonResponse([
                "success" => false,
                "error" => "Database connection failed",
                "details" => $lastException->getMessage(),
                "hint" => "Verify MySQL Host, Database Name, User, and Password in backend/config.php or db_credentials.json"
            ], 500);
        }
    }
    return $pdo;
}

/**
 * Safe database connection getter that returns null rather than terminating
 */
function getDbSafe() {
    try {
        return getDb(true);
    } catch (Throwable $e) {
        return null;
    }
}

/**
 * Ensures all required tables exist in the MySQL database.
 * Auto-seeding is disabled by default so users can start with a fresh clean database.
 */
function ensureTablesExist($pdo, $allowSeed = false) {
    $logFile = __DIR__ . '/db_debug.log';

    // 1. Table: users
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `users` (
            `id` VARCHAR(64) NOT NULL,
            `name` VARCHAR(150) NOT NULL,
            `email` VARCHAR(150) NOT NULL,
            `phone_number` VARCHAR(30) DEFAULT NULL,
            `google_sub` VARCHAR(255) DEFAULT NULL,
            `password_hash` VARCHAR(255) NOT NULL,
            `role` VARCHAR(50) NOT NULL DEFAULT 'customer',
            `store_name` VARCHAR(200) DEFAULT NULL,
            `avatar` TEXT DEFAULT NULL,
            `created_at` DATETIME DEFAULT NULL,
            `updated_at` DATETIME DEFAULT NULL,
            PRIMARY KEY (`id`),
            UNIQUE KEY `idx_users_email` (`email`),
            UNIQUE KEY `idx_users_google_sub` (`google_sub`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        try {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `phone_number` VARCHAR(30) DEFAULT NULL");
        } catch (Exception $columnError) {
            try {
                $pdo->exec("ALTER TABLE `users` ADD COLUMN `phone_number` VARCHAR(30) DEFAULT NULL");
            } catch (Exception $ignored) {}
        }
        try {
            $googleSubColumn = $pdo->query("SHOW COLUMNS FROM `users` LIKE 'google_sub'")->fetch();
            if (!$googleSubColumn) {
                $pdo->exec("ALTER TABLE `users` ADD COLUMN `google_sub` VARCHAR(255) DEFAULT NULL");
            }
            $googleSubIndex = $pdo->query("SHOW INDEX FROM `users` WHERE `Key_name` = 'idx_users_google_sub'")->fetch();
            if (!$googleSubIndex) {
                $pdo->exec("ALTER TABLE `users` ADD UNIQUE KEY `idx_users_google_sub` (`google_sub`)");
            }
        } catch (Exception $googleSchemaError) {
            @file_put_contents($logFile, date('c') . " [MIGRATE Google user identity ERROR] " . $googleSchemaError->getMessage() . "\n", FILE_APPEND);
        }
    } catch (Exception $e) {
        @file_put_contents($logFile, date('c') . " [CREATE users ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
    }

    // 2. Table: products
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `products` (
            `id` VARCHAR(64) NOT NULL,
            `title` VARCHAR(255) NOT NULL,
            `category` VARCHAR(100) NOT NULL,
            `price` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            `original_price` DECIMAL(12, 2) DEFAULT NULL,
            `rating` DECIMAL(3, 2) NOT NULL DEFAULT 5.00,
            `reviews_count` INT NOT NULL DEFAULT 0,
            `stock` INT NOT NULL DEFAULT 0,
            `status` VARCHAR(50) NOT NULL DEFAULT 'active',
            `badge` VARCHAR(50) DEFAULT NULL,
            `image` MEDIUMTEXT DEFAULT NULL,
            `description` TEXT DEFAULT NULL,
            `specs` TEXT DEFAULT NULL,
            `created_at` DATETIME DEFAULT NULL,
            `updated_at` DATETIME DEFAULT NULL,
            PRIMARY KEY (`id`),
            KEY `idx_products_category` (`category`),
            KEY `idx_products_status` (`status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (Exception $e) {
        @file_put_contents($logFile, date('c') . " [CREATE products ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
    }

    // 3. Table: orders
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `orders` (
            `id` VARCHAR(64) NOT NULL,
            `customer_name` VARCHAR(150) NOT NULL,
            `customer_email` VARCHAR(150) NOT NULL,
            `total_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            `subtotal` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            `tax` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            `shipping` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            `shipping_address` TEXT DEFAULT NULL,
            `payment_method` VARCHAR(255) NOT NULL DEFAULT 'Lipa na M-PESA',
            `status` VARCHAR(50) NOT NULL DEFAULT 'Processing',
            `tracking_number` VARCHAR(100) DEFAULT NULL,
            `items` MEDIUMTEXT DEFAULT NULL,
            `created_at` DATETIME DEFAULT NULL,
            `updated_at` DATETIME DEFAULT NULL,
            PRIMARY KEY (`id`),
            KEY `idx_orders_customer_email` (`customer_email`),
            KEY `idx_orders_status` (`status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (Exception $e) {
        @file_put_contents($logFile, date('c') . " [CREATE orders ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
    }

    // 4. Table: password_resets
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `password_resets` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `email` VARCHAR(150) NOT NULL,
            `token` VARCHAR(100) NOT NULL,
            `code` VARCHAR(10) NOT NULL,
            `expires_at` DATETIME NOT NULL,
            `created_at` DATETIME DEFAULT NULL,
            KEY `idx_reset_email` (`email`),
            KEY `idx_reset_token` (`token`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (Exception $e) {
        @file_put_contents($logFile, date('c') . " [CREATE password_resets ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
    }

    // 5. Table: mpesa_transactions
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `mpesa_transactions` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `reference` VARCHAR(100) NOT NULL,
            `order_id` VARCHAR(64) DEFAULT NULL,
            `phone_number` VARCHAR(30) NOT NULL,
            `amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            `status` VARCHAR(50) NOT NULL DEFAULT 'QUEUED',
            `mpesa_receipt` VARCHAR(100) DEFAULT NULL,
            `checkout_request_id` VARCHAR(150) DEFAULT NULL,
            `payment_reference` VARCHAR(150) DEFAULT NULL,
            `customer_name` VARCHAR(150) DEFAULT NULL,
            `raw_payload` MEDIUMTEXT DEFAULT NULL,
            `created_at` DATETIME DEFAULT NULL,
            `updated_at` DATETIME DEFAULT NULL,
            UNIQUE KEY `idx_mpesa_ref` (`reference`),
            KEY `idx_mpesa_order` (`order_id`),
            KEY `idx_mpesa_status` (`status`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (Exception $e) {
        @file_put_contents($logFile, date('c') . " [CREATE mpesa_transactions ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
    }

    // 6. Customer messages for the businessman inbox
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `customer_messages` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `customer_name` VARCHAR(150) NOT NULL,
            `customer_email` VARCHAR(150) NOT NULL,
            `customer_phone` VARCHAR(30) DEFAULT NULL,
            `subject` VARCHAR(150) NOT NULL,
            `message_body` TEXT NOT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_customer_messages_created` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (Exception $e) {
        @file_put_contents($logFile, date('c') . " [CREATE customer_messages ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
    }

    // Demo data seeding: ONLY executed when explicitly requested ($allowSeed = true, e.g. via install.php)
    if ($allowSeed) {
        // 5. Seed Users if table is empty
        try {
            $userCount = (int)$pdo->query("SELECT COUNT(*) FROM `users`")->fetchColumn();
            if ($userCount === 0) {
                $userStmt = $pdo->prepare("INSERT IGNORE INTO `users` (`id`, `name`, `email`, `password_hash`, `role`, `store_name`, `avatar`, `created_at`, `updated_at`) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())");
                $userStmt->execute([
                    'user-merchant-1',
                    'Alexander Vance',
                    'businessman@aura.com',
                    password_hash('admin123', PASSWORD_DEFAULT),
                    'businessman',
                    'Vance Luxury Haute Goods',
                    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'
                ]);
                $userStmt->execute([
                    'user-customer-1',
                    'Sophia Laurent',
                    'customer@aura.com',
                    password_hash('customer123', PASSWORD_DEFAULT),
                    'customer',
                    NULL,
                    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80'
                ]);
            }
        } catch (Exception $e) {
            @file_put_contents($logFile, date('c') . " [SEED users ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
        }

        // 6. Seed Products if table is empty
        try {
            $prodCount = (int)$pdo->query("SELECT COUNT(*) FROM `products`")->fetchColumn();
            if ($prodCount === 0) {
                $prodStmt = $pdo->prepare("INSERT IGNORE INTO `products` (`id`, `title`, `category`, `price`, `original_price`, `rating`, `reviews_count`, `stock`, `status`, `badge`, `image`, `description`, `specs`, `created_at`, `updated_at`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())");

                $seedProducts = [
                    [
                        'prod-101', 'Chronos Regalia Automatic Watch', 'Watches', 188500.00, 234000.00, 4.90, 128, 8, 'active', 'Bestseller',
                        'assets/images/watch.jpg',
                        'Swiss-engineered mechanical automatic movement encased in polished 18k rose gold bezel. Features an anti-reflective double-domed sapphire crystal face, genuine alligator leather strap, 100m water resistance, and an open exhibition caseback.',
                        '{"Case Material":"18k Rose Gold & 316L Stainless Steel","Movement":"Automatic Calibre AC-89","Power Reserve":"48 Hours","Strap":"Hand-stitched Alligator Leather","Water Resistance":"10 ATM (100 Meters)"}'
                    ],
                    [
                        'prod-102', 'Aura Sonics H1 Pro Wireless Headphones', 'Audio', 49400.00, 58500.00, 4.80, 94, 15, 'active', 'Featured',
                        'assets/images/headphones.jpg',
                        'Audiophile-grade studio headphones featuring 50mm custom planar magnetic drivers, adaptive hybrid active noise cancellation, and warm brushed copper trim. Delivers lossless 24-bit/192kHz Bluetooth streaming.',
                        '{"Driver Size":"50mm Custom Planar Magnetic","Battery Life":"42 Hours (ANC On)","Connectivity":"Bluetooth 5.4 + 3.5mm Lossless DAC","Weight":"285g"}'
                    ],
                    [
                        'prod-103', 'L\'Artigiano Executive Cognac Briefcase', 'Leather Goods', 67600.00, 80600.00, 5.00, 62, 6, 'active', 'Artisan Craft',
                        'assets/images/briefcase.jpg',
                        'Full-grain vegetable-tanned Florentine leather briefcase with hand-burnished edges and solid brass hardware. Features dedicated padded compartments for a 16-inch MacBook Pro and luxury pens.',
                        '{"Material":"Full-Grain Italian Calfskin Leather","Hardware":"Solid Brushed Antiqued Brass","Laptop Fit":"Up to 16-inch Laptop","Dimensions":"41cm x 30cm x 9cm"}'
                    ],
                    [
                        'prod-104', 'Aurora Nocturna Artisan Perfume (100ml)', 'Fragrance', 31200.00, 36400.00, 4.70, 112, 12, 'active', 'Limited Edition',
                        'assets/images/perfume.jpg',
                        'An opulent extrait de parfum opening with rare saffron and Calabrian bergamot, evolving into a sultry heart of Taif rose and smoked agarwood (oud). Anchored by Madagascar bourbon vanilla and dark leather.',
                        '{"Concentration":"Extrait de Parfum (32% Oil)","Volume":"100ml / 3.4 fl oz","Top Notes":"Saffron, Calabrian Bergamot","Heart Notes":"Taif Rose, Smoked Oud","Base Notes":"Madagascar Vanilla, Ambergris"}'
                    ],
                    [
                        'prod-105', 'Vanguard Titanium Polarized Aviators', 'Accessories', 38350.00, 45500.00, 4.90, 85, 9, 'active', 'New Arrival',
                        'assets/images/sunglasses.jpg',
                        'Ultralight Japanese aerospace-grade beta-titanium aviator sunglasses engineered for supreme balance. Features scratch-resistant mineral glass lenses with 9-layer anti-reflective polarization.',
                        '{"Frame Material":"Aerospace Beta-Titanium (14g)","Lenses":"Polarized Mineral Glass (Category 3)","UV Protection":"100% UVA / UVB / HEV (UV400)"}'
                    ],
                    [
                        'prod-106', 'Aethelgard Damascus Steel Fountain Pen', 'Accessories', 25350.00, 31200.00, 4.80, 47, 4, 'active', 'Collector Piece',
                        'assets/images/pen.jpg',
                        'Hand-forged 320-layer Damascus steel barrel with an acid-etched organic water-wave pattern. Fitted with an 18k solid two-tone gold nib (Medium) and iridium point for effortless ink flow.',
                        '{"Barrel Material":"320-Layer Pattern-Welded Damascus Steel","Nib":"18k Solid Bi-Color Gold","Filling System":"Piston Filler"}'
                    ]
                ];

                foreach ($seedProducts as $p) {
                    $prodStmt->execute($p);
                }
            }
        } catch (Exception $e) {
            @file_put_contents($logFile, date('c') . " [SEED products ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
        }

    }
}

// -----------------------------------------------------------------------------
// 4. Utility Functions
// -----------------------------------------------------------------------------
function jsonResponse($data, $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

function getRequestBody() {
    $rawInput = file_get_contents('php://input');
    if (!empty($rawInput)) {
        $data = json_decode($rawInput, true);
        if (json_last_error() === JSON_ERROR_NONE) {
            return $data;
        }
    }
    return $_POST;
}
