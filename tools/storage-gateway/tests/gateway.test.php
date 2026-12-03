<?php
declare(strict_types=1);

/**
 * End-to-end test of the PHP gateway using the built-in server.
 * Run: php tools/storage-gateway/tests/gateway.test.php
 */

$root = dirname(__DIR__);
$storage = sys_get_temp_dir() . '/newsportal-gateway-test-' . bin2hex(random_bytes(4));
$nonces = sys_get_temp_dir() . '/newsportal-gateway-nonce-' . bin2hex(random_bytes(4));
mkdir($storage, 0750, true);
mkdir($nonces, 0750, true);

$secret = 'test-secret-' . bin2hex(random_bytes(8));
$port = 8099;
$env = array_merge(getenv(), [
    'GATEWAY_SECRET' => $secret,
    'GATEWAY_STORAGE_ROOT' => $storage,
    'GATEWAY_NONCE_DIR' => $nonces,
    'GATEWAY_MAX_BYTES' => (string) (2 * 1024 * 1024),
    'GATEWAY_CLOCK_SKEW_SECONDS' => '300',
]);
$log = tempnam(sys_get_temp_dir(), 'gateway-log-');
$server = proc_open(
    [PHP_BINARY, '-S', '127.0.0.1:' . $port, $root . '/index.php'],
    [1 => ['file', $log, 'w'], 2 => ['file', $log, 'w']],
    $pipes,
    $root,
    $env,
);
if (!is_resource($server)) {
    fwrite(STDERR, "Unable to start PHP server\n");
    exit(1);
}
register_shutdown_function(static function () use ($server, $storage, $nonces, $log): void {
    proc_terminate($server);
    foreach ([$storage, $nonces] as $directory) {
        if (!is_dir($directory)) { continue; }
        $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($items as $item) {
            $item->isDir() ? @rmdir($item->getPathname()) : @unlink($item->getPathname());
        }
        @rmdir($directory);
    }
    @unlink($log);
});

$base = 'http://127.0.0.1:' . $port;
$failures = 0;
$checks = 0;

function http(string $method, string $url, ?string $body = null, array $headers = []): array
{
    $headerLines = implode("\r\n", $headers);
    $context = stream_context_create(['http' => [
        'method' => $method,
        'header' => $headerLines,
        'content' => $body ?? '',
        'ignore_errors' => true,
        'timeout' => 15,
        'follow_location' => 0,
    ]]);
    $response = @file_get_contents($url, false, $context);
    $rawHeaders = $http_response_header ?? [];
    $status = 0;
    $headerText = '';
    foreach ($rawHeaders as $line) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $matches) === 1) {
            $status = (int) $matches[1];
            $headerText = '';
        } else {
            $headerText .= $line . "\n";
        }
    }
    return ['status' => $status, 'headers' => $headerText, 'body' => $response === false ? '' : $response];
}

function sign(string $secret, string $method, string $pathWithQuery, string $body, ?string $nonce = null): array
{
    $timestamp = (string) time();
    $nonce ??= bin2hex(random_bytes(16));
    $digest = hash('sha256', $body);
    return [
        'x-timestamp: ' . $timestamp,
        'x-nonce: ' . $nonce,
        'x-signature: ' . hash_hmac('sha256', $method . "\n" . $pathWithQuery . "\n" . $timestamp . "\n" . $digest, $secret),
    ];
}

function check(string $name, bool $condition, string $detail = ''): void
{
    global $failures, $checks;
    $checks++;
    if ($condition) {
        echo "PASS " . $name . "\n";
        return;
    }
    $failures++;
    echo "FAIL " . $name . ($detail !== '' ? ' :: ' . $detail : '') . "\n";
}

// Wait for the server.
for ($attempt = 0; $attempt < 50; $attempt++) {
    $probe = @http('GET', $base . '/health');
    if ($probe['status'] === 200) {
        break;
    }
    usleep(100000);
}

check('health', (http('GET', $base . '/health')['status']) === 200);

$key = 'tenants/tenant-a/articles/2026/01/test-640.webp';
$payload = 'image-bytes-' . bin2hex(random_bytes(8));
$path = '/upload?path=' . rawurlencode($key);
$response = http('POST', $base . $path, $payload, array_merge(sign($secret, 'POST', $path, $payload), ['content-type: image/webp']));
check('signed upload', $response['status'] === 200, $response['body']);

$unsigned = http('POST', $base . $path, $payload);
check('upload without signature is rejected', $unsigned['status'] === 401, (string) $unsigned['status']);

$badSig = http('POST', $base . $path, $payload, ['x-timestamp: ' . time(), 'x-nonce: ' . bin2hex(random_bytes(16)), 'x-signature: ' . str_repeat('a', 64)]);
check('invalid signature is rejected', $badSig['status'] === 401);

$nonce = bin2hex(random_bytes(16));
http('POST', $base . $path, $payload, sign($secret, 'POST', $path, $payload, $nonce));
$replay = http('POST', $base . $path, $payload, sign($secret, 'POST', $path, $payload, $nonce));
check('nonce replay is rejected', $replay['status'] === 409, (string) $replay['status']);

$public = http('GET', $base . '/media/' . $key);
check('public read of media', $public['status'] === 200 && $public['body'] === $payload);
check('public read sets immutable cache', str_contains($public['headers'], 'immutable'));

$highKey = 'tenants/tenant-a/epaper/pages/ed-1/p001-high.webp';
$highPath = '/upload?path=' . rawurlencode($highKey);
http('POST', $base . $highPath, 'premium', sign($secret, 'POST', $highPath, 'premium'));
check('public read of premium key is blocked', http('GET', $base . '/media/' . $highKey)['status'] === 403);

$tokenBody = rtrim(strtr(base64_encode(json_encode(['key' => $highKey, 'tenantId' => 'tenant-a', 'subscriptionId' => null, 'exp' => time() + 60, 'name' => 'page.pdf'])), '+/', '-_'), '=');
$token = $tokenBody . '.' . rtrim(strtr(base64_encode(hash_hmac('sha256', $tokenBody, $secret, true)), '+/', '-_'), '=');
$signed = http('GET', $base . '/download?token=' . rawurlencode($token));
check('signed download works', $signed['status'] === 200 && $signed['body'] === 'premium', (string) $signed['status']);
check('signed download is private', str_contains($signed['headers'], 'private, no-store'));

$expiredBody = rtrim(strtr(base64_encode(json_encode(['key' => $highKey, 'exp' => time() - 10])), '+/', '-_'), '=');
$expiredToken = $expiredBody . '.' . rtrim(strtr(base64_encode(hash_hmac('sha256', $expiredBody, $secret, true)), '+/', '-_'), '=');
check('expired token is rejected', http('GET', $base . '/download?token=' . rawurlencode($expiredToken))['status'] === 401);
$tampered = $tokenBody . '.' . str_repeat('b', 43);
check('tampered token is rejected', http('GET', $base . '/download?token=' . rawurlencode($tampered))['status'] === 401);

$existsPath = '/exists?path=' . rawurlencode($key);
check('exists returns 200', (http('HEAD', $base . $existsPath, null, sign($secret, 'HEAD', $existsPath, '')))['status'] === 200);
$missingPath = '/exists?path=' . rawurlencode('tenants/tenant-a/missing.webp');
check('exists returns 404 for missing', (http('HEAD', $base . $missingPath, null, sign($secret, 'HEAD', $missingPath, '')))['status'] === 404);

$listPath = '/list?prefix=' . rawurlencode('tenants/tenant-a/');
$listed = json_decode(http('GET', $base . $listPath, null, sign($secret, 'GET', $listPath, ''))['body'], true);
check('list returns uploaded objects', ($listed['count'] ?? 0) >= 2, $listPath);

$usagePath = '/usage?tenant=tenant-a';
$usage = json_decode(http('GET', $base . $usagePath, null, sign($secret, 'GET', $usagePath, ''))['body'], true);
check('usage counts tenant bytes', ($usage['bytes'] ?? 0) >= strlen($payload) + 7);

$traversalCookie = 'tenants/tenant-a/../../etc/passwd';
$traversalPath = '/upload?path=' . rawurlencode($traversalCookie);
$traversal = http('POST', $base . $traversalPath, 'x', sign($secret, 'POST', $traversalPath, 'x'));
check('path traversal is blocked', $traversal['status'] === 400, (string) $traversal['status']);

$copyPath = '/copy?from=' . rawurlencode($key) . '&to=' . rawurlencode('tenants/tenant-a/articles/2026/01/test-1600.webp');
check('copy works', http('POST', $base . $copyPath, '', sign($secret, 'POST', $copyPath, ''))['status'] === 200);
$movePath = '/move?from=' . rawurlencode('tenants/tenant-a/articles/2026/01/test-1600.webp') . '&to=' . rawurlencode('tenants/tenant-a/articles/2026/01/moved.webp');
check('move works', http('POST', $base . $movePath, '', sign($secret, 'POST', $movePath, ''))['status'] === 200);

$deletePath = '/delete?path=' . rawurlencode($key);
check('delete works', http('DELETE', $base . $deletePath, null, sign($secret, 'DELETE', $deletePath, ''))['status'] === 200);
check('deleted object is gone', http('GET', $base . '/media/' . $key)['status'] === 404);

$tooBig = str_repeat('x', 3 * 1024 * 1024);
$bigPath = '/upload?path=' . rawurlencode('tenants/tenant-a/big.bin');
check('oversized upload rejected', http('POST', $base . $bigPath, $tooBig, sign($secret, 'POST', $bigPath, $tooBig))['status'] === 413);

echo "\n" . ($failures === 0 ? 'ALL PASSED' : $failures . ' FAILED') . ' (' . $checks . ' checks)' . "\n";
exit($failures === 0 ? 0 : 1);