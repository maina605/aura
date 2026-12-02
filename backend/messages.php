<?php
/**
 * AuraCommerce - Customer Message API
 * Accepts public contact messages and exposes the inbox to authenticated businessmen.
 */

require_once __DIR__ . '/config.php';

ini_set('session.use_strict_mode', '1');
ini_set('session.cookie_httponly', '1');
ini_set('session.cookie_samesite', 'Lax');
if (!empty($_SERVER['HTTPS']) && strtolower($_SERVER['HTTPS']) !== 'off') {
    ini_set('session.cookie_secure', '1');
}
session_start();

$pdo = getDb();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

if ($action === 'submit' && $method === 'POST') {
    $data = getRequestBody();
    if (!is_array($data)) {
        jsonResponse(["success" => false, "error" => "Invalid message data."], 400);
    }

    $name = is_string($data['name'] ?? null) ? trim($data['name']) : '';
    $email = is_string($data['email'] ?? null) ? trim(strtolower($data['email'])) : '';
    $phone = is_string($data['phone'] ?? null) ? trim($data['phone']) : '';
    $subject = is_string($data['subject'] ?? null) ? trim($data['subject']) : '';
    $message = is_string($data['message'] ?? null) ? trim($data['message']) : '';

    $allowedSubjects = ['Order and delivery', 'Product enquiry', 'Returns and support', 'Other'];
    if ($name === '' || strlen($name) > 150) {
        jsonResponse(["success" => false, "error" => "Enter your name (up to 150 characters)."], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) {
        jsonResponse(["success" => false, "error" => "Enter a valid email address."], 400);
    }
    if (strlen($phone) > 30) {
        jsonResponse(["success" => false, "error" => "Phone number must be 30 characters or fewer."], 400);
    }
    if (!in_array($subject, $allowedSubjects, true)) {
        jsonResponse(["success" => false, "error" => "Choose a valid message subject."], 400);
    }
    if ($message === '' || strlen($message) > 5000) {
        jsonResponse(["success" => false, "error" => "Enter a message (up to 5,000 characters)."], 400);
    }

    try {
        $stmt = $pdo->prepare("
            INSERT INTO `customer_messages`
                (`customer_name`, `customer_email`, `customer_phone`, `subject`, `message_body`, `created_at`)
            VALUES (?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$name, $email, $phone ?: null, $subject, $message]);

        jsonResponse([
            "success" => true,
            "message" => "Your message has been sent to AuraCommerce. Our team will reply by email.",
            "messageId" => (int)$pdo->lastInsertId()
        ], 201);
    } catch (PDOException $e) {
        error_log("AuraCommerce customer message save failed: " . $e->getMessage());
        jsonResponse(["success" => false, "error" => "We could not save your message. Please try again."], 500);
    }
}

if ($action === 'inbox' && $method === 'GET') {
    if (empty($_SESSION['auth_user_id'])) {
        jsonResponse(["success" => false, "error" => "Please sign in again to view customer messages."], 401);
    }
    if (($_SESSION['auth_user_role'] ?? '') !== 'businessman') {
        jsonResponse(["success" => false, "error" => "Only businessman accounts can view customer messages."], 403);
    }

    try {
        $stmt = $pdo->query("
            SELECT `id`, `customer_name`, `customer_email`, `customer_phone`,
                   `subject`, `message_body`, `created_at`
            FROM `customer_messages`
            ORDER BY `created_at` DESC, `id` DESC
            LIMIT 200
        ");
        jsonResponse(["success" => true, "messages" => $stmt->fetchAll()]);
    } catch (PDOException $e) {
        error_log("AuraCommerce customer message inbox failed: " . $e->getMessage());
        jsonResponse(["success" => false, "error" => "Could not load customer messages."], 500);
    }
}

jsonResponse(["success" => false, "error" => "Unsupported request action."], 404);
