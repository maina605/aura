<?php
/**
 * AuraCommerce - System & Database Health Check Diagnostic
 * Use to verify server capabilities, phpMyAdmin tables, and live database connectivity
 */

require_once __DIR__ . '/config.php';

$results = [
    "timestamp" => date('c'),
    "php_version" => PHP_VERSION,
    "server_software" => $_SERVER['SERVER_SOFTWARE'] ?? 'Unknown',
    "pdo_installed" => extension_loaded('pdo'),
    "pdo_mysql_installed" => extension_loaded('pdo_mysql'),
    "database_connection" => "untested",
    "db_host" => DB_HOST,
    "db_name" => DB_NAME,
    "tables" => [],
    "table_counts" => [],
    "table_status" => []
];

try {
    $pdo = getDb(true);
    $results["database_connection"] = "connected";

    // Re-run ensureTablesExist explicitly to verify
    ensureTablesExist($pdo, false);

    // Check all tables in live database
    $stmt = $pdo->query("SHOW TABLES");
    $tables = $stmt->fetchAll(PDO::FETCH_COLUMN);
    $results["tables"] = $tables;

    $requiredTables = ['users', 'products', 'orders', 'password_resets'];
    $allOperational = true;

    foreach ($requiredTables as $table) {
        if (in_array($table, $tables)) {
            $count = (int)$pdo->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn();
            $results["table_counts"][$table] = $count;
            $results["table_status"][$table] = "Operational ({$count} records in phpMyAdmin)";
        } else {
            $results["table_status"][$table] = "MISSING";
            $allOperational = false;
        }
    }

    $results["status"] = $allOperational ? "All MySQL tables operational and verified" : "Some tables pending creation";
} catch (Exception $e) {
    $results["database_connection"] = "failed";
    $results["error"] = $e->getMessage();
}

jsonResponse($results);
