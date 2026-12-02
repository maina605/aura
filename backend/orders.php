<?php
/**
 * AuraCommerce - Orders & Fulfillment API Endpoint
 * Handles customer order placement, Lipa na M-PESA records, and status updates
 * Fully compatible with MySQL & phpMyAdmin on InfinityFree / Localhost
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
// 1. UPDATE STATUS: Order fulfillment status (?action=update_status or PATCH)
// -----------------------------------------------------------------------------
if ($action === 'update_status' || $method === 'PATCH') {
    $id = $data['id'] ?? ($_GET['id'] ?? null);
    $status = $data['status'] ?? ($_GET['status'] ?? null);

    $validStatuses = ['Processing', 'Shipped', 'Delivered', 'Cancelled'];
    if (!$id || !in_array($status, $validStatuses)) {
        jsonResponse([
            "success" => false, 
            "error" => "Valid order ID and status (Processing, Shipped, Delivered, Cancelled) required."
        ], 400);
    }

    try {
        $stmt = $pdo->prepare("UPDATE `orders` SET `status` = ?, `updated_at` = NOW() WHERE `id` = ?");
        $stmt->execute([$status, $id]);

        jsonResponse([
            "success" => true,
            "message" => "Order #{$id} status updated to {$status}"
        ]);
    } catch (PDOException $e) {
        jsonResponse([
            "success" => false,
            "error" => "Failed to update order status in database",
            "details" => $e->getMessage()
        ], 500);
    }
}

// -----------------------------------------------------------------------------
// 2. GET: Fetch orders (all or filtered by customer email)
// -----------------------------------------------------------------------------
if ($method === 'GET') {
    $id = $_GET['id'] ?? null;
    $email = $_GET['email'] ?? null;

    if ($id) {
        $stmt = $pdo->prepare("SELECT * FROM `orders` WHERE `id` = ? LIMIT 1");
        $stmt->execute([$id]);
        $order = $stmt->fetch();

        if (!$order) {
            jsonResponse(["success" => false, "error" => "Order not found"], 404);
        }

        $order['customerName'] = $order['customer_name'];
        $order['customerEmail'] = $order['customer_email'];
        $order['paymentMethod'] = $order['payment_method'];
        $order['totalAmount'] = (float)$order['total_amount'];
        $order['subtotal'] = (float)$order['subtotal'];
        $order['tax'] = (float)$order['tax'];
        $order['shipping'] = (float)$order['shipping'];
        $order['shippingAddress'] = !empty($order['shipping_address']) ? json_decode($order['shipping_address'], true) : [];
        $order['items'] = !empty($order['items']) ? json_decode($order['items'], true) : [];
        $order['trackingNumber'] = $order['tracking_number'];
        $order['date'] = $order['created_at'];

        jsonResponse(["success" => true, "order" => $order]);
    }

    $sql = "SELECT * FROM `orders` WHERE 1=1";
    $params = [];

    if (!empty($email)) {
        $sql .= " AND `customer_email` = ?";
        $params[] = trim($email);
    }

    $sql .= " ORDER BY `created_at` DESC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $orders = [];
    foreach ($rows as $row) {
        $orders[] = [
            "id" => $row['id'],
            "customerName" => $row['customer_name'],
            "customerEmail" => $row['customer_email'],
            "totalAmount" => (float)$row['total_amount'],
            "subtotal" => (float)$row['subtotal'],
            "tax" => (float)$row['tax'],
            "shipping" => (float)$row['shipping'],
            "shippingAddress" => !empty($row['shipping_address']) ? json_decode($row['shipping_address'], true) : [],
            "paymentMethod" => $row['payment_method'],
            "status" => $row['status'],
            "trackingNumber" => $row['tracking_number'],
            "items" => !empty($row['items']) ? json_decode($row['items'], true) : [],
            "date" => $row['created_at']
        ];
    }

    jsonResponse([
        "success" => true,
        "count" => count($orders),
        "orders" => $orders
    ]);
}

// -----------------------------------------------------------------------------
// 3. POST / CREATE: Place new customer order (Checkout)
// -----------------------------------------------------------------------------
if ($action === 'create' || $method === 'POST') {
    if (empty($data['items']) || !isset($data['totalAmount']) || empty($data['customerEmail'])) {
        jsonResponse(["success" => false, "error" => "Items, total amount, and customer email are required."], 400);
    }

    $id = !empty($data['id']) ? trim($data['id']) : ('ORD-' . rand(1000, 9999));
    $customerName = !empty($data['customerName']) ? trim($data['customerName']) : 'Valued Client';
    $customerEmail = trim($data['customerEmail']);
    $totalAmount = (float)$data['totalAmount'];
    $subtotal = isset($data['subtotal']) ? (float)$data['subtotal'] : $totalAmount;
    $tax = isset($data['tax']) ? (float)$data['tax'] : 0.00;
    $shipping = isset($data['shipping']) ? (float)$data['shipping'] : 0.00;
    $paymentMethod = !empty($data['paymentMethod']) ? trim($data['paymentMethod']) : 'Lipa na M-PESA';
    $status = !empty($data['status']) ? $data['status'] : 'Processing';
    $trackingNumber = !empty($data['trackingNumber']) ? $data['trackingNumber'] : ('AURA-EXP-' . rand(100000, 999999));

    $shippingAddress = $data['shippingAddress'] ?? [];
    $shippingAddressJson = is_string($shippingAddress) ? $shippingAddress : json_encode($shippingAddress, JSON_UNESCAPED_UNICODE);

    $items = $data['items'] ?? [];
    $itemsJson = is_string($items) ? $items : json_encode($items, JSON_UNESCAPED_UNICODE);

    try {
        $stmt = $pdo->prepare("
            INSERT INTO `orders` 
            (`id`, `customer_name`, `customer_email`, `total_amount`, `subtotal`, `tax`, `shipping`, `shipping_address`, `payment_method`, `status`, `tracking_number`, `items`, `created_at`, `updated_at`)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            ON DUPLICATE KEY UPDATE
                `customer_name` = VALUES(`customer_name`),
                `customer_email` = VALUES(`customer_email`),
                `total_amount` = VALUES(`total_amount`),
                `subtotal` = VALUES(`subtotal`),
                `tax` = VALUES(`tax`),
                `shipping` = VALUES(`shipping`),
                `shipping_address` = VALUES(`shipping_address`),
                `payment_method` = VALUES(`payment_method`),
                `status` = VALUES(`status`),
                `tracking_number` = VALUES(`tracking_number`),
                `items` = VALUES(`items`),
                `updated_at` = NOW()
        ");

        $stmt->execute([
            $id, $customerName, $customerEmail, $totalAmount, $subtotal, $tax,
            $shipping, $shippingAddressJson, $paymentMethod, $status, $trackingNumber, $itemsJson
        ]);

        // Deduct stock units for each purchased product
        $itemsArray = is_array($items) ? $items : json_decode($itemsJson, true);
        if (is_array($itemsArray)) {
            $updateStockStmt = $pdo->prepare("UPDATE `products` SET `stock` = GREATEST(0, `stock` - ?) WHERE `id` = ?");
            foreach ($itemsArray as $item) {
                if (!empty($item['id']) && !empty($item['quantity'])) {
                    $updateStockStmt->execute([(int)$item['quantity'], $item['id']]);
                }
            }
        }

        jsonResponse([
            "success" => true,
            "message" => "Order successfully placed and recorded in database",
            "orderId" => $id,
            "trackingNumber" => $trackingNumber
        ], 201);
    } catch (PDOException $e) {
        jsonResponse([
            "success" => false,
            "error" => "Failed to record order in database",
            "details" => $e->getMessage()
        ], 500);
    }
}

jsonResponse(["success" => false, "error" => "Method not supported"], 405);
