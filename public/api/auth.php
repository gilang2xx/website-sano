<?php
// Login CMS /admin, langkah 1. State di cookie dicocokkan lagi di callback.php (anti CSRF).
// Kredensial disimpan di atas public_html supaya tidak ikut repo publik dan tidak tertimpa deploy.
header('Cache-Control: no-store');
$cfg = @include dirname(__DIR__, 2) . '/cms-oauth.php';
if (empty($cfg['client_id'])) {
    http_response_code(500);
    exit('Kredensial OAuth CMS belum diisi di server.');
}

$state = bin2hex(random_bytes(16));
setcookie('decap_oauth_state', $state, [
    'expires' => time() + 600, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax',
]);
header('Location: https://github.com/login/oauth/authorize?' . http_build_query([
    'client_id' => $cfg['client_id'],
    'redirect_uri' => 'https://sanomatrassehat.com/api/callback',
    'scope' => 'repo',
    'state' => $state,
]), true, 302);
