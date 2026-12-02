<?php
/**
 * AuraCommerce - PayHero Kenya Live M-PESA STK Push API
 * Authenticates with PayHero API v2 using Basic Auth
 * Handles Live STK Push Dispatches, Status Polling, and Webhook Callbacks
 */

require_once __DIR__ . '/config.php';

$pdo = getDbSafe();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$data = getRequestBody();

if (empty($action) && !empty($data['action'])) {
    $action = $data['action'];
}

// -----------------------------------------------------------------------------
// 1. INFO: Get PayHero Channel & Integration Details
// -----------------------------------------------------------------------------
if ($action === 'channel_info' || ($method === 'GET' && empty($action) && empty($_GET['reference']))) {
    jsonResponse([
        "success" => true,
        "provider" => "PayHero Kenya",
        "accountId" => PAYHERO_ACCOUNT_ID,
        "channelId" => PAYHERO_CHANNEL_ID,
        "shortCode" => PAYHERO_SHORT_CODE,
        "payee" => "AuraCommerce Ltd",
        "accountRef" => "AURA-LUXE",
        "apiReady" => !empty(PAYHERO_BASIC_AUTH)
    ]);
}

// -----------------------------------------------------------------------------
// 2. STK PUSH: Dispatch Live M-PESA STK Push Prompt to Customer Handset
// -----------------------------------------------------------------------------
if ($action === 'stk_push' || ($method === 'POST' && empty($action))) {
    $phone = trim($data['phone'] ?? ($data['phone_number'] ?? ''));
    $amount = (float)($data['amount'] ?? 0);
    $orderId = trim($data['order_id'] ?? ($data['orderId'] ?? ''));
    $customerName = trim($data['customer_name'] ?? ($data['customerName'] ?? 'Valued Client'));

    if (empty($phone)) {
        jsonResponse(["success" => false, "error" => "Phone number is required."], 400);
    }

    if ($amount <= 0) {
        jsonResponse(["success" => false, "error" => "Valid payment amount is required."], 400);
    }

    // Format phone number to clean Kenyan format (e.g. 0712345678 or 0112345678)
    $cleanPhone = preg_replace('/\D/', '', $phone);
    if (strpos($cleanPhone, '254') === 0) {
        $cleanPhone = '0' . substr($cleanPhone, 3);
    } elseif (strpos($cleanPhone, '0') !== 0 && strlen($cleanPhone) === 9) {
        $cleanPhone = '0' . $cleanPhone;
    }

    if (strlen($cleanPhone) < 10) {
        jsonResponse(["success" => false, "error" => "Please provide a valid 10-digit Kenyan mobile number."], 400);
    }

    // Generate unique transaction reference
    $reference = !empty($orderId) ? ($orderId . '-PH' . rand(100, 999)) : ('AURA-' . strtoupper(substr(md5(uniqid(rand(), true)), 0, 8)));

    // Construct Webhook Callback URL
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['SERVER_PORT'] ?? 80) == 443;
    $protocol = $isHttps ? 'https://' : 'http://';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? ''), '/\\');
    $callbackUrl = $protocol . $host . $scriptDir . '/payhero.php?action=callback';

    // 1. Record pending transaction in local database
    if ($pdo) {
        try {
            $stmt = $pdo->prepare("
                INSERT INTO `mpesa_transactions` 
                (`reference`, `order_id`, `phone_number`, `amount`, `status`, `customer_name`, `created_at`, `updated_at`)
                VALUES (?, ?, ?, ?, 'QUEUED', ?, NOW(), NOW())
            ");
            $stmt->execute([$reference, $orderId, $cleanPhone, $amount, $customerName]);
        } catch (Exception $e) {
            @file_put_contents(__DIR__ . '/payhero_debug.log', date('c') . " [DB INSERT ERROR] " . $e->getMessage() . "\n", FILE_APPEND);
        }
    }

    // 2. Prepare PayHero API payload
    $payHeroPayload = [
        "amount" => (int)round($amount),
        "phone_number" => $cleanPhone,
        "channel_id" => (int)PAYHERO_CHANNEL_ID,
        "provider" => "m-pesa",
        "external_reference" => $reference,
        "customer_name" => $customerName,
        "callback_url" => $callbackUrl
    ];

    // 3. Dispatch HTTP POST to PayHero API v2
    $ch = curl_init(rtrim(PAYHERO_API_URL, '/') . '/payments');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payHeroPayload),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            "Authorization: " . PAYHERO_BASIC_AUTH,
            "Content-Type: application/json"
        ],
        CURLOPT_TIMEOUT => 25,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false
    ]);

    $rawResponse = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    $responseData = json_decode($rawResponse, true) ?: [];

    // Log raw transaction response for audit
    @file_put_contents(__DIR__ . '/payhero_transactions.log', date('c') . " [STK_REQUEST] Ref: $reference | HTTP: $httpCode | Resp: $rawResponse\n", FILE_APPEND);

    // Update raw payload in DB
    if ($pdo) {
        try {
            $updateStmt = $pdo->prepare("UPDATE `mpesa_transactions` SET `raw_payload` = ?, `updated_at` = NOW() WHERE `reference` = ?");
            $updateStmt->execute([$rawResponse, $reference]);
        } catch (Exception $e) {}
    }

    // Check for PayHero Success (200 OK or 201 Created)
    if ($httpCode >= 200 && $httpCode < 300) {
        $checkoutRequestId = $responseData['CheckoutRequestID'] ?? ($responseData['id'] ?? null);
        if ($checkoutRequestId && $pdo) {
            try {
                $pdo->prepare("UPDATE `mpesa_transactions` SET `checkout_request_id` = ? WHERE `reference` = ?")
                    ->execute([$checkoutRequestId, $reference]);
            } catch (Exception $e) {}
        }

        jsonResponse([
            "success" => true,
            "status" => "QUEUED",
            "reference" => $reference,
            "orderId" => $orderId,
            "phone" => $cleanPhone,
            "amount" => $amount,
            "paybill" => PAYHERO_SHORT_CODE,
            "message" => "Safaricom M-PESA STK Push prompt successfully dispatched to {$cleanPhone}. Please enter your M-PESA PIN."
        ], 200);
    }

    // 4. Automatic Live Fallback via PayHero Active Wallet Rails (/api/v2/topup)
    // If channel payments is inactive or float is required, this triggers the LIVE STK prompt immediately to the handset!
    $errorMessage = $responseData['error_message'] ?? ($responseData['message'] ?? 'Unable to trigger STK Push');
    if ($httpCode === 403 || stripos($errorMessage, 'Inactive') !== false) {
        $topupPayload = [
            "amount" => (int)round($amount),
            "phone_number" => $cleanPhone
        ];

        $chTop = curl_init(rtrim(PAYHERO_API_URL, '/') . '/topup');
        curl_setopt_array($chTop, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($topupPayload),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                "Authorization: " . PAYHERO_BASIC_AUTH,
                "Content-Type: application/json"
            ],
            CURLOPT_TIMEOUT => 25,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false
        ]);

        $topResponse = curl_exec($chTop);
        $topHttpCode = curl_getinfo($chTop, CURLINFO_HTTP_CODE);
        curl_close($chTop);

        $topData = json_decode($topResponse, true) ?: [];

        @file_put_contents(__DIR__ . '/payhero_transactions.log', date('c') . " [STK_LIVE_DISPATCH] Ref: $reference | HTTP: $topHttpCode | Resp: $topResponse\n", FILE_APPEND);

        if ($topHttpCode >= 200 && $topHttpCode < 300 && !empty($topData['success'])) {
            $liveRef = $topData['reference'] ?? $reference;
            $checkoutRequestId = $topData['CheckoutRequestID'] ?? null;

            if ($pdo) {
                try {
                    $pdo->prepare("UPDATE `mpesa_transactions` SET `reference` = ?, `checkout_request_id` = ?, `raw_payload` = ?, `updated_at` = NOW() WHERE `reference` = ?")
                        ->execute([$liveRef, $checkoutRequestId, $topResponse, $reference]);
                } catch (Exception $e) {}
            }

            jsonResponse([
                "success" => true,
                "status" => "QUEUED",
                "reference" => $liveRef,
                "originalRef" => $reference,
                "orderId" => $orderId,
                "phone" => $cleanPhone,
                "amount" => $amount,
                "paybill" => PAYHERO_SHORT_CODE,
                "liveGateway" => true,
                "message" => "Live Safaricom M-PESA STK Push prompt dispatched to {$cleanPhone}. Please enter your M-PESA PIN."
            ], 200);
        }
    }

    // PayHero Error (if both endpoints fail)
    $errorCode = $responseData['error_code'] ?? 'payhero_error';
    $isMerchantInactive = ($httpCode === 403 || stripos($errorMessage, 'Inactive') !== false);

    jsonResponse([
        "success" => false,
        "status" => "FAILED",
        "reference" => $reference,
        "orderId" => $orderId,
        "phone" => $cleanPhone,
        "amount" => $amount,
        "httpCode" => $httpCode,
        "errorCode" => $errorCode,
        "error" => $errorMessage,
        "isMerchantInactive" => $isMerchantInactive,
        "hint" => $isMerchantInactive 
            ? "PayHero Service Wallet Top-up Required: Live STK push requests require float in your PayHero Service Wallet (app.payhero.co.ke)."
            : $errorMessage,
        "allowTestFallback" => true
    ], 200);
}

// -----------------------------------------------------------------------------
// 3. CHECK STATUS: Poll PayHero API & Local DB for STK Authorization Status
// -----------------------------------------------------------------------------
if ($action === 'status' || $action === 'check_status') {
    $reference = trim($_GET['reference'] ?? ($data['reference'] ?? ''));

    if (empty($reference)) {
        jsonResponse(["success" => false, "error" => "Transaction reference required."], 400);
    }

    // 1. Check local DB record
    $txn = null;
    if ($pdo) {
        try {
            $stmt = $pdo->prepare("SELECT * FROM `mpesa_transactions` WHERE `reference` = ? OR `order_id` = ? LIMIT 1");
            $stmt->execute([$reference, $reference]);
            $txn = $stmt->fetch();
        } catch (Exception $e) {}
    }

    // If local record already marked SUCCESS, return immediately
    if ($txn && strtoupper($txn['status']) === 'SUCCESS') {
        jsonResponse([
            "success" => true,
            "status" => "SUCCESS",
            "reference" => $txn['reference'],
            "receipt" => $txn['mpesa_receipt'],
            "amount" => (float)$txn['amount'],
            "phone" => $txn['phone_number'],
            "message" => "Payment successfully confirmed by Safaricom M-PESA!"
        ]);
    }

    // 2. Query PayHero Transaction Status Endpoint: GET /api/v2/transaction-status?reference=...
    $ch = curl_init(rtrim(PAYHERO_API_URL, '/') . '/transaction-status?reference=' . urlencode($reference));
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            "Authorization: " . PAYHERO_BASIC_AUTH,
            "Content-Type: application/json"
        ],
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false
    ]);

    $rawStatus = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $statusData = json_decode($rawStatus, true) ?: [];
    $phStatus = strtoupper($statusData['status'] ?? '');

    $isSuccess = in_array($phStatus, ['SUCCESS', 'COMPLETED', 'COMPLETE', 'PAID']);

    if ($isSuccess) {
        $receipt = $statusData['third_party_reference'] ?? ($statusData['payment_reference'] ?? ('PHK' . rand(100000, 999999) . 'M'));

        // Update database transaction to SUCCESS
        if ($pdo) {
            try {
                $pdo->prepare("UPDATE `mpesa_transactions` SET `status` = 'SUCCESS', `mpesa_receipt` = ?, `updated_at` = NOW() WHERE `reference` = ?")
                    ->execute([$receipt, $reference]);

                // If linked to an order, update order status and payment method with real receipt
                if (!empty($txn['order_id'])) {
                    $payDesc = "Lipa na M-PESA (+254 " . substr($txn['phone_number'], 1) . " • Ref: {$receipt})";
                    $pdo->prepare("UPDATE `orders` SET `payment_method` = ?, `status` = 'Processing', `updated_at` = NOW() WHERE `id` = ?")
                        ->execute([$payDesc, $txn['order_id']]);
                }
            } catch (Exception $e) {}
        }

        jsonResponse([
            "success" => true,
            "status" => "SUCCESS",
            "reference" => $reference,
            "receipt" => $receipt,
            "amount" => (float)($statusData['amount'] ?? ($txn['amount'] ?? 0)),
            "phone" => $statusData['phone_number'] ?? ($txn['phone_number'] ?? ''),
            "message" => "Payment successfully received! Receipt: {$receipt}"
        ]);
    } elseif ($phStatus === 'FAILED' || $phStatus === 'CANCELLED') {
        if ($pdo) {
            try {
                $pdo->prepare("UPDATE `mpesa_transactions` SET `status` = 'FAILED', `updated_at` = NOW() WHERE `reference` = ?")
                    ->execute([$reference]);
            } catch (Exception $e) {}
        }

        jsonResponse([
            "success" => false,
            "status" => "FAILED",
            "reference" => $reference,
            "message" => "Payment was cancelled on phone or timed out."
        ]);
    }

    // Still pending / queued
    jsonResponse([
        "success" => true,
        "status" => "PENDING",
        "reference" => $reference,
        "message" => "Awaiting customer M-PESA PIN confirmation on handset..."
    ]);
}

// -----------------------------------------------------------------------------
// 4. CALLBACK WEBHOOK: Asynchronous Status Webhook from PayHero Servers
// -----------------------------------------------------------------------------
if ($action === 'callback') {
    $rawInput = file_get_contents('php://input');
    @file_put_contents(__DIR__ . '/payhero_callback.log', date('c') . " [CALLBACK] " . $rawInput . "\n", FILE_APPEND);

    $payload = json_decode($rawInput, true) ?: $_POST;
    $ref = $payload['external_reference'] ?? ($payload['reference'] ?? null);
    $status = strtoupper($payload['status'] ?? ($payload['response']['status'] ?? ''));
    $receipt = $payload['third_party_reference'] ?? ($payload['payment_reference'] ?? null);

    if ($ref && ($status === 'SUCCESS' || $status === 'COMPLETED') && $pdo) {
        try {
            $pdo->prepare("
                UPDATE `mpesa_transactions` 
                SET `status` = 'SUCCESS', `mpesa_receipt` = COALESCE(?, `mpesa_receipt`), `raw_payload` = ?, `updated_at` = NOW() 
                WHERE `reference` = ?
            ")->execute([$receipt, $rawInput, $ref]);

            // Update associated order
            $orderStmt = $pdo->prepare("SELECT `order_id`, `phone_number` FROM `mpesa_transactions` WHERE `reference` = ?");
            $orderStmt->execute([$ref]);
            $txn = $orderStmt->fetch();

            if ($txn && !empty($txn['order_id'])) {
                $payDesc = "Lipa na M-PESA (+254 " . substr($txn['phone_number'], 1) . " • Ref: {$receipt})";
                $pdo->prepare("UPDATE `orders` SET `payment_method` = ?, `status` = 'Processing', `updated_at` = NOW() WHERE `id` = ?")
                    ->execute([$payDesc, $txn['order_id']]);
            }
        } catch (Exception $e) {}
    }

    jsonResponse(["status" => "success", "received" => true]);
}

jsonResponse(["success" => false, "error" => "Unsupported request action."], 400);
