<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('zlib.output_compression', '0');

$remote = $_SERVER['REMOTE_ADDR'] ?? '';
$host = strtolower($_SERVER['HTTP_HOST'] ?? '');
$uri = $_SERVER['REQUEST_URI'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? '';
$allowed = in_array($remote, ['127.0.0.1', '::1', '10.8.0.70', '10.8.0.71'], true);
$validHost = preg_match('/^(?:localhost|127\.0\.0\.1|10\.8\.0\.[0-9]{1,3})(?::80)?$/D', $host);

if (!$allowed || !$validHost || !preg_match('~^/typeready(?:/|\?|$)~D', $uri)) {
    http_response_code(403);
    exit;
}
if (!in_array($method, ['GET', 'HEAD', 'POST'], true)) {
    header('Allow: GET, HEAD, POST');
    http_response_code(405);
    exit;
}

$incoming = array_change_key_case(getallheaders());
$forwarded = [
    'Host: ' . $host,
    'X-Forwarded-Host: ' . $host,
    'X-Forwarded-Proto: http',
    'X-Forwarded-Port: 80',
];
foreach ([
    'accept', 'accept-language', 'cache-control', 'content-type', 'cookie', 'origin', 'range',
    'referer', 'user-agent', 'if-range', 'if-modified-since', 'if-none-match', 'rsc', 'next-action',
    'next-url', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch',
] as $name) {
    if (isset($incoming[$name])) {
        $forwarded[] = $name . ': ' . $incoming[$name];
    }
}

$upload = null;
$options = [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_NOBODY => $method === 'HEAD',
    CURLOPT_HTTPHEADER => $forwarded,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_CONNECTTIMEOUT => 3,
    CURLOPT_TIMEOUT => 180,
    CURLOPT_PROXY => '',
];
if ($method === 'POST') {
    $length = filter_var($_SERVER['CONTENT_LENGTH'] ?? '', FILTER_VALIDATE_INT, [
        'options' => ['min_range' => 0, 'max_range' => 101 * 1024 * 1024],
    ]);
    if ($length === false) {
        http_response_code(413);
        exit;
    }
    $upload = fopen('php://input', 'rb');
    if ($upload === false) {
        http_response_code(400);
        exit;
    }
    $options[CURLOPT_UPLOAD] = true;
    $options[CURLOPT_READFUNCTION] = static function ($handle, $stream, int $length) use ($upload): string {
        return fread($upload, $length) ?: '';
    };
    $options[CURLOPT_INFILESIZE] = $length;
    $options[CURLOPT_HTTPHEADER][] = 'Expect:';
}

$responseStatus = 0;
$upstream = curl_init('http://127.0.0.1:3001' . $uri);
$options[CURLOPT_HEADERFUNCTION] = static function ($handle, string $line) use (&$responseStatus): int {
    if (preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $match)) {
        $responseStatus = (int) $match[1];
        if ($responseStatus >= 200) {
            http_response_code($responseStatus);
        }
        return strlen($line);
    }
    $colon = strpos($line, ':');
    if ($responseStatus < 200 || $colon === false) {
        return strlen($line);
    }
    $name = strtolower(substr($line, 0, $colon));
    if (in_array($name, ['connection', 'transfer-encoding', 'keep-alive', 'upgrade', 'trailer'], true)) {
        return strlen($line);
    }
    $value = trim(substr($line, $colon + 1));
    if ($name === 'location' && str_starts_with($value, '/') && !str_starts_with($value, '//') &&
        !preg_match('~^/typeready(?:/|\?|$)~D', $value)) {
        $value = '/typeready' . $value;
    }
    header($name . ': ' . $value, false);
    return strlen($line);
};
$options[CURLOPT_WRITEFUNCTION] = static function ($handle, string $chunk): int {
    echo $chunk;
    flush();
    return strlen($chunk);
};
while (ob_get_level() > 0) {
    ob_end_clean();
}
$ok = curl_setopt_array($upstream, $options) && curl_exec($upstream);
curl_close($upstream);
if (is_resource($upload)) {
    fclose($upload);
}
if ($ok === false && !headers_sent()) {
    http_response_code(502);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'TypeReady preview is unavailable.';
}
