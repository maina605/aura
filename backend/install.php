<?php
/**
 * AuraCommerce - 1-Click Database Setup & Auto-Installer
 * Execute this file in your browser to automatically build tables and seed data
 * Perfect for InfinityFree hosting and Local Laragon environments
 */

header('Content-Type: text/html; charset=utf-8');

$configFile = __DIR__ . '/config.php';
$sqlFile = __DIR__ . '/db.sql';
$credsFile = __DIR__ . '/db_credentials.json';

$statusLog = [];
$isSuccess = false;
$errorMessage = null;

// Handle manual credential configuration submission
if (isset($_POST['save_and_install'])) {
    $newHost = trim($_POST['db_host'] ?? '');
    $newPort = trim($_POST['db_port'] ?? '3306');
    $newName = trim($_POST['db_name'] ?? '');
    $newUser = trim($_POST['db_user'] ?? '');
    $newPass = $_POST['db_pass'] ?? '';

    if (!empty($newHost) && !empty($newName) && !empty($newUser)) {
        $creds = [
            'host' => $newHost,
            'port' => !empty($newPort) ? $newPort : '3306',
            'dbname' => $newName,
            'user' => $newUser,
            'pass' => $newPass
        ];
        file_put_contents($credsFile, json_encode($creds, JSON_PRETTY_PRINT));
        $statusLog[] = "💾 Saved database credentials to backend/db_credentials.json";
    }
}

if (file_exists($configFile)) {
    require_once $configFile;
} else {
    $errorMessage = "Missing backend/config.php file.";
}

// Check if credentials are placeholder
$isPlaceholder = defined('DB_PASS') && (DB_PASS === 'YOUR_INFINITYFREE_PASSWORD' || strpos(DB_NAME, 'epiz_xxxxxx') !== false);

// Run installation
if (!$errorMessage && (isset($_POST['run_install']) || isset($_POST['save_and_install']) || isset($_GET['auto']) || isset($_GET['run']))) {
    try {
        $pdo = getDb(true); // true = throw Exception on failure so we can display it nicely
        $statusLog[] = "✅ Database connection established to: " . DB_HOST;

        // Execute guaranteed table creation and seeding
        ensureTablesExist($pdo, true);
        $statusLog[] = "✅ Successfully verified & built all MySQL database schemas.";

        // Verify counts
        $prodCount = (int)$pdo->query("SELECT COUNT(*) FROM `products`")->fetchColumn();
        $userCount = (int)$pdo->query("SELECT COUNT(*) FROM `users`")->fetchColumn();
        $orderCount = (int)$pdo->query("SELECT COUNT(*) FROM `orders`")->fetchColumn();

        $statusLog[] = "✅ Verified Catalog: {$prodCount} luxury products initialized in KSh.";
        $statusLog[] = "✅ Verified Users: {$userCount} accounts created (Store Owner: businessman@aura.com).";
        $statusLog[] = "✅ Verified Orders: {$orderCount} initial fulfillment records populated.";

        $isSuccess = true;
    } catch (Exception $e) {
        $errorMessage = $e->getMessage();
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>AuraCommerce - MySQL Database Installer</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <style>
    :root {
      --bg: #090a0f;
      --card: #12141c;
      --gold: #d4af37;
      --gold-light: #f3e5ab;
      --emerald: #10b981;
      --rose: #ef4444;
      --text: #f8fafc;
      --muted: #94a3b8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .install-card {
      background: var(--card);
      border: 1px solid rgba(212, 175, 55, 0.35);
      border-radius: 20px;
      max-width: 680px;
      width: 100%;
      padding: 40px;
      box-shadow: 0 25px 60px rgba(0,0,0,0.8), 0 0 35px rgba(212, 175, 55, 0.1);
    }
    .install-header {
      text-align: center;
      margin-bottom: 24px;
    }
    .emblem {
      width: 64px;
      height: 64px;
      border-radius: 16px;
      background: linear-gradient(135deg, #f3e5ab, #d4af37);
      color: #090a0f;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.8rem;
      margin-bottom: 16px;
      box-shadow: 0 8px 24px rgba(212, 175, 55, 0.3);
    }
    h1 {
      font-family: 'Outfit', sans-serif;
      font-size: 1.8rem;
      font-weight: 800;
      color: #fff;
      margin-bottom: 6px;
    }
    p.sub { color: var(--muted); font-size: 0.92rem; }
    .config-box {
      background: rgba(0,0,0,0.5);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 24px;
      font-size: 0.88rem;
    }
    .config-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-bottom: 1px solid rgba(255,255,255,0.04);
    }
    .config-row:last-child { border-bottom: none; }
    .config-label { color: var(--muted); }
    .config-val { font-family: monospace; color: var(--gold-light); font-weight: 600; }
    .btn-run {
      width: 100%;
      padding: 16px;
      background: linear-gradient(135deg, #d4af37 0%, #aa8210 100%);
      color: #090a0f;
      border: none;
      border-radius: 12px;
      font-size: 1.05rem;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      transition: all 0.25s ease;
      box-shadow: 0 6px 20px rgba(212, 175, 55, 0.3);
    }
    .btn-run:hover {
      transform: translateY(-2px);
      box-shadow: 0 10px 28px rgba(212, 175, 55, 0.45);
      background: linear-gradient(135deg, #f3e5ab 0%, #d4af37 100%);
    }
    .log-box {
      background: #000;
      border: 1px solid rgba(16, 185, 129, 0.3);
      border-radius: 12px;
      padding: 18px;
      margin-top: 24px;
      font-size: 0.86rem;
      line-height: 1.7;
      color: #34d399;
    }
    .error-box {
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.4);
      border-radius: 12px;
      padding: 18px;
      margin-top: 24px;
      color: #fca5a5;
      font-size: 0.88rem;
    }
    .form-group {
      margin-bottom: 14px;
    }
    .form-label {
      display: block;
      font-size: 0.84rem;
      color: var(--muted);
      margin-bottom: 6px;
      font-weight: 500;
    }
    .form-input {
      width: 100%;
      padding: 12px 14px;
      background: rgba(0,0,0,0.4);
      border: 1px solid rgba(212, 175, 55, 0.25);
      border-radius: 8px;
      color: #fff;
      font-family: inherit;
      font-size: 0.92rem;
      outline: none;
      transition: border 0.2s;
    }
    .form-input:focus {
      border-color: var(--gold);
    }
    .password-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }
    .password-input-wrap .form-input {
      padding-right: 46px;
    }
    .btn-toggle-password {
      position: absolute;
      top: 50%;
      right: 12px;
      transform: translateY(-50%);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px;
      border: 0;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      font-size: 1rem;
    }
    .btn-toggle-password:hover,
    .btn-toggle-password:focus-visible {
      color: var(--gold);
    }
    .btn-toggle-password:focus-visible {
      outline: 1px solid var(--gold);
      outline-offset: 2px;
      border-radius: 4px;
    }
    .toggle-section {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid rgba(255,255,255,0.08);
    }
    .links-row {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }
    .btn-link {
      flex: 1;
      padding: 12px;
      border-radius: 10px;
      text-align: center;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.92rem;
    }
    .btn-link.primary {
      background: var(--gold);
      color: #090a0f;
    }
    .btn-link.secondary {
      background: rgba(255,255,255,0.06);
      color: #fff;
      border: 1px solid rgba(255,255,255,0.12);
    }
  </style>
</head>
<body>

  <div class="install-card">
    <div class="install-header">
      <div class="emblem"><i class="fa-solid fa-database"></i></div>
      <h1>AuraCommerce MySQL Auto-Installer</h1>
      <p class="sub">1-Click Database Creation & Seed Initialization</p>
    </div>

    <div class="config-box">
      <div class="config-row">
        <span class="config-label">Target MySQL Host:</span>
        <span class="config-val"><?php echo defined('DB_HOST') ? htmlspecialchars(DB_HOST) : 'Undefined'; ?></span>
      </div>
      <div class="config-row">
        <span class="config-label">Target Database:</span>
        <span class="config-val"><?php echo defined('DB_NAME') ? htmlspecialchars(DB_NAME) : 'Undefined'; ?></span>
      </div>
      <div class="config-row">
        <span class="config-label">Database User:</span>
        <span class="config-val"><?php echo defined('DB_USER') ? htmlspecialchars(DB_USER) : 'Undefined'; ?></span>
      </div>
      <div class="config-row">
        <span class="config-label">Environment:</span>
        <span class="config-val"><?php echo (isset($isLocalhost) && $isLocalhost) ? 'Localhost (Laragon)' : 'Remote (InfinityFree)'; ?></span>
      </div>
    </div>

    <?php if (!$isSuccess && !$isPlaceholder && empty($errorMessage)): ?>
      <form method="POST">
        <button type="submit" name="run_install" value="1" class="btn-run">
          <i class="fa-solid fa-play"></i>
          <span>Execute Database Setup Now</span>
        </button>
      </form>
    <?php endif; ?>

    <?php if ($isPlaceholder || !empty($errorMessage)): ?>
      <?php if (!empty($errorMessage)): ?>
        <div class="error-box">
          <strong><i class="fa-solid fa-triangle-exclamation me-1"></i> Connection Notice:</strong><br>
          <?php echo htmlspecialchars($errorMessage); ?>
        </div>
      <?php endif; ?>

      <div class="toggle-section">
        <h3 style="font-size: 1.05rem; margin-bottom: 12px; color: var(--gold-light);">
          <i class="fa-solid fa-key me-1"></i> Configure InfinityFree MySQL Credentials
        </h3>
        <p style="color: var(--muted); font-size: 0.84rem; margin-bottom: 16px;">
          Find these details in your <strong>InfinityFree Client Area &rarr; Manage Account &rarr; MySQL Databases</strong>:
        </p>

        <form method="POST">
          <div class="form-group">
            <label class="form-label">MySQL Host (e.g. sql300.infinityfree.com or sql202.epizy.com):</label>
            <input type="text" name="db_host" class="form-input" required value="<?php echo defined('DB_HOST') && DB_HOST !== 'sql300.infinityfree.com' ? htmlspecialchars(DB_HOST) : ''; ?>" placeholder="sqlXXX.infinityfree.com">
          </div>

          <div style="display: flex; gap: 12px;">
            <div class="form-group" style="flex: 1;">
              <label class="form-label">Database Name (e.g. epiz_12345678_auracommerce):</label>
              <input type="text" name="db_name" class="form-input" required value="<?php echo defined('DB_NAME') && strpos(DB_NAME, 'xxxxxx') === false ? htmlspecialchars(DB_NAME) : ''; ?>" placeholder="epiz_XXXXXXX_dbname">
            </div>

            <div class="form-group" style="flex: 1;">
              <label class="form-label">Database User (e.g. epiz_12345678):</label>
              <input type="text" name="db_user" class="form-input" required value="<?php echo defined('DB_USER') && strpos(DB_USER, 'xxxxxx') === false ? htmlspecialchars(DB_USER) : ''; ?>" placeholder="epiz_XXXXXXX">
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Database Password (Your InfinityFree vPanel Account Password):</label>
            <div class="password-input-wrap">
              <input type="password" id="dbPass" name="db_pass" class="form-input" required placeholder="Enter your vPanel password">
              <button type="button" class="btn-toggle-password" data-password-toggle aria-label="Show password" aria-controls="dbPass" title="Show password">
                <i class="fa-solid fa-eye" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <button type="submit" name="save_and_install" value="1" class="btn-run" style="margin-top: 10px;">
            <i class="fa-solid fa-bolt"></i>
            <span>Save Credentials & Run Database Installer</span>
          </button>
        </form>
      </div>
    <?php endif; ?>

    <?php if ($isSuccess): ?>
      <div class="log-box">
        <?php foreach ($statusLog as $log): ?>
          <div><?php echo htmlspecialchars($log); ?></div>
        <?php endforeach; ?>
      </div>

      <div class="links-row">
        <a href="../index.html" class="btn-link primary">
          <i class="fa-solid fa-store me-1"></i> Open Storefront
        </a>
        <a href="../index.html#merchant" class="btn-link secondary">
          <i class="fa-solid fa-gauge-high me-1"></i> Open Merchant Dashboard
        </a>
      </div>
    <?php endif; ?>
  </div>

  <script src="../js/password-toggle.js?v=20261031_01"></script>
</body>
</html>
