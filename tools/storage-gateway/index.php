<?php
declare(strict_types=1);

/**
 * News Portal storage gateway.
 *
 * A dependency-free PHP 8.2+ storage endpoint for cPanel/shared hosting.
 * Management operations are HMAC signed by the API; browser reads use either
 * a public media path or a short-lived signed download token.
 */

const GATEWAY_VERSION = '1.0.0';

function env_value(string $name, ?string $default = null): ?string
{
    $value = getenv($name);
    if ($value === false || $value === '') {
        return $default;
    }
    return $value;
}

function config(): array
{
    $root = env_value('GATEWAY_STORAGE_ROOT', __DIR__ . '/storage');
    $root = is_dir($root) ? realpath($root) : $root;
    return [
        'root' => rtrim((string) $root, DIRECTORY_SEPARATOR),
        'secret' => (string) env_value('GATEWAY_SECRET', 'dev-gateway-secret-change-me'),
        'public_prefix' => '/' . trim((string) env_value('GATEWAY_PUBLIC_PREFIX', 'media'), '/'),
        'download_prefix' => '/' . trim((string) env_value('GATEWAY_DOWNLOAD_PREFIX', 'download'), '/'),
        'max_bytes' => (int) env_value('GATEWAY_MAX_BYTES', (string) (210 * 1024 * 1024)),
        'clock_skew' => (int) env_value('GATEWAY_CLOCK_SKEW_SECONDS', '300'),
        'nonce_dir' => (string) env_value('GATEWAY_NONCE_DIR', sys_get_temp_dir() . '/newsportal-gateway-nonces'),
        'ip_allowlist' => array_values(array_filter(array_map('trim', explode(',', (string) env_value('GATEWAY_IP_ALLOWLIST', ''))))),
        'debug' => env_value('GATEWAY_DEBUG', '0') === '1',
    ];
}

function json_response(int $status, array $payload): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(int $status, string $message): never
{
    json_response($status, ['ok' => false, 'error' => $message]);
}

function b64url_decode(string $value): string|false
{
    $value = strtr($value, '-_', '+/');
    $padding = strlen($value) % 4;
    if ($padding > 0) {
        $value .= str_repeat('=', 4 - $padding);
    }
    return base64_decode($value, true);
}

function b64url_encode(string $value): string
{
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function sanitize_key(string $raw): string
{
    $raw = rawurldecode(trim($raw));
    if ($raw === '' || strlen($raw) > 900) {
        fail(400, 'Invalid storage key length');
    }
    if (str_contains($raw, "\0") || str_contains($raw, '\\') || str_starts_with($raw, '/') || preg_match('/^[a-zA-Z]:/', $raw) === 1) {
        fail(400, 'Invalid storage key');
    }
    $parts = explode('/', $raw);
    foreach ($parts as $part) {
        if ($part === '' || $part === '.' || $part === '..') {
            fail(400, 'Path traversal blocked');
        }
        if (preg_match('/[<>:"|?*\x00-\x1f]/', $part) === 1) {
            fail(400, 'Invalid character in storage key');
        }
    }
    return implode('/', $parts);
}

function absolute_path(array $config, string $key): string
{
    $safe = sanitize_key($key);
    $full = $config['root'] . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $safe);
    $prefix = $config['root'] . DIRECTORY_SEPARATOR;
    if (!str_starts_with($full, $prefix)) {
        fail(403, 'Path traversal blocked');
    }
    return $full;
}

function is_sensitive_key(string $key): bool
{
    $name = strtolower(basename($key));
    return str_contains($name, '-high.webp')
        || str_contains($name, 'original.pdf')
        || str_contains($name, '-private.')
        || str_starts_with($key, 'private/');
}

function content_type(string $path): string
{
    $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    $types = [
        'webp' => 'image/webp', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png',
        'gif' => 'image/gif', 'avif' => 'image/avif', 'svg' => 'image/svg+xml', 'pdf' => 'application/pdf',
        'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'wav' => 'audio/wav', 'mp4' => 'video/mp4',
        'webm' => 'video/webm', 'json' => 'application/json', 'csv' => 'text/csv', 'txt' => 'text/plain',
    ];
    return $types[$extension] ?? 'application/octet-stream';
}

function send_file(string $path, bool $public, ?string $downloadName = null): never
{
    if (!is_file($path) || !is_readable($path)) {
        fail(404, 'Object not found');
    }
    $size = filesize($path);
    $etag = '"' . hash_file('sha256', $path) . '"';
    header('Content-Type: ' . content_type($path));
    header('Content-Length: ' . (string) $size);
    header('X-Content-Type-Options: nosniff');
    header('Accept-Ranges: none');
    header('ETag: ' . $etag);
    header($public ? 'Cache-Control: public, max-age=31536000, immutable' : 'Cache-Control: private, no-store');
    if ($downloadName !== null && $downloadName !== '') {
        header('Content-Disposition: attachment; filename="' . str_replace(['"', "\r", "\n"], '', $downloadName) . '"');
    }
    if (isset($_SERVER['HTTP_IF_NONE_MATCH']) && trim((string) $_SERVER['HTTP_IF_NONE_MATCH']) === $etag) {
        http_response_code(304);
        exit;
    }
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        fail(500, 'Unable to read object');
    }
    fpassthru($handle);
    fclose($handle);
    exit;
}

function client_ip(): string
{
    $forwarded = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    if ($forwarded !== '') {
        $first = trim(explode(',', $forwarded)[0]);
        if (filter_var($first, FILTER_VALIDATE_IP) !== false) {
            return $first;
        }
    }
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

function ip_allowed(array $config): bool
{
    if ($config['ip_allowlist'] === []) {
        return true;
    }
    return in_array(client_ip(), $config['ip_allowlist'], true);
}

function consume_nonce(array $config, string $nonce): void
{
    if (!is_dir($config['nonce_dir']) && !@mkdir($config['nonce_dir'], 0700, true) && !is_dir($config['nonce_dir'])) {
        fail(500, 'Nonce store unavailable');
    }
    $path = $config['nonce_dir'] . '/' . hash('sha256', $nonce);
    $now = time();
    $handle = @fopen($path, 'x');
    if ($handle === false) {
        fail(409, 'Replay detected');
    }
    fwrite($handle, (string) $now);
    fclose($handle);
    @chmod($path, 0600);
    $expired = glob($config['nonce_dir'] . '/*') ?: [];
    foreach ($expired as $file) {
        if (@filemtime($file) < $now - $config['clock_skew'] * 2) {
            @unlink($file);
        }
    }
}

function require_signature(array $config, string $method, string $pathWithQuery, string $body): void
{
    if (!ip_allowed($config)) {
        fail(403, 'IP address is not allowed');
    }
    $timestamp = (string) ($_SERVER['HTTP_X_TIMESTAMP'] ?? '');
    $nonce = (string) ($_SERVER['HTTP_X_NONCE'] ?? '');
    $signature = (string) ($_SERVER['HTTP_X_SIGNATURE'] ?? '');
    if (!preg_match('/^\d{10,13}$/', $timestamp) || strlen($nonce) < 16 || strlen($nonce) > 200 || !preg_match('/^[a-f0-9]{64}$/', $signature)) {
        fail(401, 'Missing or invalid signature headers');
    }
    $seconds = strlen($timestamp) > 10 ? (int) floor(((int) $timestamp) / 1000) : (int) $timestamp;
    if (abs(time() - $seconds) > $config['clock_skew']) {
        fail(401, 'Request timestamp is outside the allowed window');
    }
    $expected = hash_hmac('sha256', $method . "\n" . $pathWithQuery . "\n" . $timestamp . "\n" . hash('sha256', $body), $config['secret']);
    if (!hash_equals($expected, $signature)) {
        fail(401, 'Signature verification failed');
    }
    consume_nonce($config, $nonce);
}

function read_body(array $config): string
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > $config['max_bytes']) {
        fail(413, 'Upload exceeds the gateway size limit');
    }
    $body = file_get_contents('php://input', false, null, 0, $config['max_bytes'] + 1);
    if ($body === false) {
        fail(400, 'Unable to read request body');
    }
    if (strlen($body) > $config['max_bytes']) {
        fail(413, 'Upload exceeds the gateway size limit');
    }
    return $body;
}

function list_objects(array $config, string $prefix): array
{
    $base = $prefix === '' ? $config['root'] : absolute_path($config, rtrim($prefix, '/'));
    if (!is_dir($base)) {
        return [];
    }
    $objects = [];
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS));
    foreach ($iterator as $file) {
        /** @var SplFileInfo $file */
        if (!$file->isFile()) {
            continue;
        }
        $full = $file->getPathname();
        $key = str_replace(DIRECTORY_SEPARATOR, '/', substr($full, strlen($config['root']) + 1));
        $objects[] = ['key' => $key, 'size' => $file->getSize(), 'lastModified' => gmdate('c', $file->getMTime())];
        if (count($objects) >= 10000) {
            break;
        }
    }
    return $objects;
}

function tenant_usage(array $config, string $tenantId): int
{
    if (!preg_match('/^[a-zA-Z0-9-]{1,64}$/', $tenantId)) {
        fail(400, 'Invalid tenant id');
    }
    $total = 0;
    foreach (list_objects($config, 'tenants/' . $tenantId . '/') as $object) {
        $total += (int) $object['size'];
    }
    return $total;
}

function verify_download_token(array $config, string $token): array
{
    $parts = explode('.', $token);
    if (count($parts) !== 2) {
        fail(401, 'Malformed download token');
    }
    [$body, $signature] = $parts;
    $expected = b64url_encode(hash_hmac('sha256', $body, $config['secret'], true));
    if (!hash_equals($expected, $signature)) {
        fail(401, 'Download token signature is invalid');
    }
    $json = b64url_decode($body);
    if ($json === false) {
        fail(401, 'Malformed download token payload');
    }
    $payload = json_decode($json, true);
    if (!is_array($payload) || !isset($payload['key'], $payload['exp'])) {
        fail(401, 'Invalid download token payload');
    }
    if ((int) $payload['exp'] < time()) {
        fail(401, 'Download link has expired');
    }
    return $payload;
}

function main(): never
{
    $config = config();
    if (!is_dir($config['root']) && !@mkdir($config['root'], 0750, true) && !is_dir($config['root'])) {
        fail(500, 'Storage root is not writable');
    }
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $uri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
    $path = parse_url($uri, PHP_URL_PATH) ?: '/';
    $query = (string) parse_url($uri, PHP_URL_QUERY);
    $pathWithQuery = $query === '' ? $path : $path . '?' . $query;

    if ($path === '/health' || $path === '/') {
        json_response(200, ['ok' => true, 'service' => 'newsportal-storage-gateway', 'version' => GATEWAY_VERSION, 'time' => gmdate('c')]);
    }

    if ($path === '/download' && $method === 'GET') {
        $token = (string) ($_GET['token'] ?? '');
        $payload = verify_download_token($config, $token);
        send_file(absolute_path($config, (string) $payload['key']), false, isset($payload['name']) ? (string) $payload['name'] : null);
    }

    if (str_starts_with($path, $config['public_prefix'] . '/') && $method === 'GET') {
        $key = substr($path, strlen($config['public_prefix']) + 1);
        $safe = sanitize_key($key);
        if (is_sensitive_key($safe)) {
            fail(403, 'Premium object requires a signed URL');
        }
        send_file(absolute_path($config, $safe), true);
    }

    $rawBody = read_body($config);
    require_signature($config, $method, $pathWithQuery, $rawBody);

    if ($path === '/upload' && $method === 'POST') {
        $key = sanitize_key((string) ($_GET['path'] ?? ''));
        $target = absolute_path($config, $key);
        $directory = dirname($target);
        if (!is_dir($directory) && !@mkdir($directory, 0750, true) && !is_dir($directory)) {
            fail(500, 'Unable to create storage directory');
        }
        $temporary = $target . '.upload-' . bin2hex(random_bytes(8));
        $written = @file_put_contents($temporary, $rawBody, LOCK_EX);
        if ($written === false) {
            @unlink($temporary);
            fail(500, 'Unable to write object');
        }
        @chmod($temporary, 0640);
        if (!@rename($temporary, $target)) {
            @unlink($temporary);
            fail(500, 'Unable to finalize object');
        }
        json_response(200, ['ok' => true, 'key' => $key, 'size' => strlen($rawBody), 'checksum' => hash('sha256', $rawBody)]);
    }

    if ($path === '/delete' && $method === 'DELETE') {
        $key = sanitize_key((string) ($_GET['path'] ?? ''));
        $target = absolute_path($config, $key);
        if (!is_file($target)) {
            json_response(404, ['ok' => false, 'error' => 'Object not found']);
        }
        if (!@unlink($target)) {
            fail(500, 'Unable to delete object');
        }
        json_response(200, ['ok' => true, 'key' => $key]);
    }

    if ($path === '/exists' && $method === 'HEAD') {
        $key = sanitize_key((string) ($_GET['path'] ?? ''));
        $target = absolute_path($config, $key);
        if (!is_file($target)) {
            http_response_code(404);
            header('Content-Type: application/json; charset=utf-8');
            exit;
        }
        header('Content-Type: ' . content_type($target));
        header('Content-Length: ' . (string) filesize($target));
        header('Last-Modified: ' . gmdate('D, d M Y H:i:s', filemtime($target)) . ' GMT');
        header('X-Content-Type-Options: nosniff');
        exit;
    }

    if ($path === '/list' && $method === 'GET') {
        $prefix = (string) ($_GET['prefix'] ?? '');
        $safe = $prefix === '' ? '' : sanitize_key(rtrim($prefix, '/'));
        $objects = list_objects($config, $safe);
        json_response(200, ['ok' => true, 'objects' => $objects, 'count' => count($objects)]);
    }

    if ($path === '/usage' && $method === 'GET') {
        $tenant = (string) ($_GET['tenant'] ?? '');
        json_response(200, ['ok' => true, 'bytes' => tenant_usage($config, $tenant)]);
    }

    if (($path === '/copy' || $path === '/move') && $method === 'POST') {
        $from = sanitize_key((string) ($_GET['from'] ?? ''));
        $to = sanitize_key((string) ($_GET['to'] ?? ''));
        $source = absolute_path($config, $from);
        $destination = absolute_path($config, $to);
        if (!is_file($source)) {
            fail(404, 'Source object not found');
        }
        if (!is_dir(dirname($destination)) && !@mkdir(dirname($destination), 0750, true) && !is_dir(dirname($destination))) {
            fail(500, 'Unable to create destination directory');
        }
        $ok = $path === '/copy' ? @copy($source, $destination) : @rename($source, $destination);
        if (!$ok) {
            fail(500, 'Object operation failed');
        }
        json_response(200, ['ok' => true, 'from' => $from, 'to' => $to]);
    }

    fail(405, 'Method or route not allowed');
}

if (PHP_SAPI === 'cli-server' && is_file(__DIR__ . ltrim((string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/'))) {
    return false;
}

main();
