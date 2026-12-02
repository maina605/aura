<?php
/**
 * AuraCommerce - Products API Endpoint
 * Handles complete Catalog CRUD operations with MySQL & phpMyAdmin
 * Supports standard GET, POST (save/update, toggle_status, delete)
 * Compatible with InfinityFree, shared Apache, and local environments
 */

require_once __DIR__ . '/config.php';

$pdo = getDb();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$data = getRequestBody();

// Support action passed in JSON body or query string
if (empty($action) && !empty($data['action'])) {
    $action = $data['action'];
}

// -----------------------------------------------------------------------------
// 1. DELETE: Remove product from catalog (?action=delete or DELETE method)
// -----------------------------------------------------------------------------
if ($action === 'delete' || $method === 'DELETE') {
    $id = $_GET['id'] ?? ($data['id'] ?? null);
    if (!$id) {
        jsonResponse(["success" => false, "error" => "Product ID is required."], 400);
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM `products` WHERE `id` = ?");
        $stmt->execute([$id]);

        jsonResponse([
            "success" => true,
            "message" => "Product deleted successfully from catalog",
            "productId" => $id
        ]);
    } catch (PDOException $e) {
        jsonResponse([
            "success" => false,
            "error" => "Failed to delete product from database",
            "details" => $e->getMessage()
        ], 500);
    }
}

// -----------------------------------------------------------------------------
// 2. TOGGLE STATUS: Active <-> Paused (?action=toggle_status or PATCH method)
// -----------------------------------------------------------------------------
if ($action === 'toggle_status' || $method === 'PATCH') {
    $id = $_GET['id'] ?? ($data['id'] ?? null);
    if (!$id) {
        jsonResponse(["success" => false, "error" => "Product ID is required."], 400);
    }

    try {
        $stmt = $pdo->prepare("SELECT `status` FROM `products` WHERE `id` = ?");
        $stmt->execute([$id]);
        $currentStatus = $stmt->fetchColumn();

        if (!$currentStatus) {
            jsonResponse(["success" => false, "error" => "Product not found in database."], 404);
        }

        $newStatus = ($currentStatus === 'active') ? 'paused' : 'active';
        $updateStmt = $pdo->prepare("UPDATE `products` SET `status` = ?, `updated_at` = NOW() WHERE `id` = ?");
        $updateStmt->execute([$newStatus, $id]);

        jsonResponse([
            "success" => true,
            "newStatus" => $newStatus,
            "message" => "Product status toggled to {$newStatus}"
        ]);
    } catch (PDOException $e) {
        jsonResponse([
            "success" => false,
            "error" => "Failed to update product status in database",
            "details" => $e->getMessage()
        ], 500);
    }
}

// -----------------------------------------------------------------------------
// 3. GET: Fetch products (all or single)
// -----------------------------------------------------------------------------
if ($method === 'GET') {
    $id = $_GET['id'] ?? null;

    if ($id) {
        $stmt = $pdo->prepare("SELECT * FROM `products` WHERE `id` = ? LIMIT 1");
        $stmt->execute([$id]);
        $product = $stmt->fetch();

        if (!$product) {
            jsonResponse(["success" => false, "error" => "Product not found"], 404);
        }

        $product['price'] = (float)$product['price'];
        $product['originalPrice'] = $product['original_price'] !== null ? (float)$product['original_price'] : null;
        $product['rating'] = (float)$product['rating'];
        $product['reviewsCount'] = (int)$product['reviews_count'];
        $product['stock'] = (int)$product['stock'];
        $product['specs'] = !empty($product['specs']) ? json_decode($product['specs'], true) : [];
        $product['createdAt'] = $product['created_at'];

        jsonResponse(["success" => true, "product" => $product]);
    }

    $category = $_GET['category'] ?? 'All';
    $search = trim($_GET['search'] ?? '');

    $sql = "SELECT * FROM `products` WHERE 1=1";
    $params = [];

    if ($category !== 'All' && !empty($category)) {
        $sql .= " AND `category` = ?";
        $params[] = $category;
    }

    if (!empty($search)) {
        $sql .= " AND (`title` LIKE ? OR `description` LIKE ? OR `category` LIKE ?)";
        $searchTerm = "%{$search}%";
        $params[] = $searchTerm;
        $params[] = $searchTerm;
        $params[] = $searchTerm;
    }

    $sql .= " ORDER BY `created_at` DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $products = [];
    foreach ($rows as $row) {
        $products[] = [
            "id" => $row['id'],
            "title" => $row['title'],
            "category" => $row['category'],
            "price" => (float)$row['price'],
            "originalPrice" => $row['original_price'] !== null ? (float)$row['original_price'] : null,
            "rating" => (float)$row['rating'],
            "reviewsCount" => (int)$row['reviews_count'],
            "stock" => (int)$row['stock'],
            "status" => $row['status'],
            "badge" => $row['badge'],
            "image" => $row['image'],
            "description" => $row['description'],
            "specs" => !empty($row['specs']) ? json_decode($row['specs'], true) : [],
            "createdAt" => $row['created_at']
        ];
    }

    jsonResponse([
        "success" => true,
        "count" => count($products),
        "products" => $products
    ]);
}

// -----------------------------------------------------------------------------
// 4. POST / PUT / SAVE: Add new product OR Update existing product in MySQL
// Uses ON DUPLICATE KEY UPDATE so all inserts and edits succeed flawlessly
// -----------------------------------------------------------------------------
if ($action === 'save' || $method === 'POST' || $method === 'PUT') {
    if (empty($data['title']) || !isset($data['price']) || empty($data['category'])) {
        jsonResponse(["success" => false, "error" => "Title, price, and category are required."], 400);
    }

    $id = !empty($data['id']) ? trim($data['id']) : ('prod-' . round(microtime(true) * 1000));
    $title = trim($data['title']);
    $category = trim($data['category']);
    $price = (float)$data['price'];
    $originalPrice = (isset($data['originalPrice']) && $data['originalPrice'] !== '' && $data['originalPrice'] !== null)
        ? (float)$data['originalPrice']
        : $price;
    $rating = !empty($data['rating']) ? (float)$data['rating'] : 5.0;
    $reviewsCount = isset($data['reviewsCount']) ? (int)$data['reviewsCount'] : 0;
    $stock = isset($data['stock']) ? (int)$data['stock'] : 10;
    $status = (!empty($data['status']) && in_array($data['status'], ['active', 'paused'])) ? $data['status'] : 'active';
    $badge = !empty($data['badge']) ? trim($data['badge']) : 'New Arrival';
    $image = !empty($data['image']) ? $data['image'] : 'assets/images/watch.jpg';
    $description = !empty($data['description']) ? trim($data['description']) : '';
    
    $specs = $data['specs'] ?? [];
    $specsJson = is_string($specs) ? $specs : json_encode($specs, JSON_UNESCAPED_UNICODE);

    try {
        $stmt = $pdo->prepare("
            INSERT INTO `products` 
            (`id`, `title`, `category`, `price`, `original_price`, `rating`, `reviews_count`, `stock`, `status`, `badge`, `image`, `description`, `specs`, `created_at`, `updated_at`)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            ON DUPLICATE KEY UPDATE
                `title` = VALUES(`title`),
                `category` = VALUES(`category`),
                `price` = VALUES(`price`),
                `original_price` = VALUES(`original_price`),
                `stock` = VALUES(`stock`),
                `status` = VALUES(`status`),
                `badge` = VALUES(`badge`),
                `image` = VALUES(`image`),
                `description` = VALUES(`description`),
                `specs` = VALUES(`specs`),
                `updated_at` = NOW()
        ");

        $stmt->execute([
            $id, $title, $category, $price, $originalPrice, $rating, $reviewsCount,
            $stock, $status, $badge, $image, $description, $specsJson
        ]);

        jsonResponse([
            "success" => true,
            "message" => "Product recorded successfully in MySQL database",
            "productId" => $id,
            "product" => [
                "id" => $id,
                "title" => $title,
                "category" => $category,
                "price" => $price,
                "originalPrice" => $originalPrice,
                "rating" => $rating,
                "reviewsCount" => $reviewsCount,
                "stock" => $stock,
                "status" => $status,
                "badge" => $badge,
                "image" => $image,
                "description" => $description
            ]
        ], 200);
    } catch (PDOException $e) {
        jsonResponse([
            "success" => false,
            "error" => "Failed to save product to database",
            "details" => $e->getMessage()
        ], 500);
    }
}

jsonResponse(["success" => false, "error" => "Method not supported"], 405);
