<?php
// Copy to config/local.php on the server (never commit real secrets).
return [
    'GATEWAY_SECRET' => 'replace-with-64-random-characters',
    'GATEWAY_STORAGE_ROOT' => dirname(__DIR__) . '/storage',
    'GATEWAY_PUBLIC_PREFIX' => '/media',
    'GATEWAY_DOWNLOAD_PREFIX' => '/download',
    'GATEWAY_MAX_BYTES' => 210 * 1024 * 1024,
];
