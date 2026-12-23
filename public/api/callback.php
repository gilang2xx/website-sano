<?php
// Login CMS /admin, langkah 2: tukar code jadi token, lalu serahkan ke jendela Decap yang membuka popup.
header('Cache-Control: no-store');
setcookie('decap_oauth_state', '', [
    'expires' => 1, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax',
]);

function selesai(string $status, array $data): never
{
    $pesan = json_encode("authorization:github:$status:" . json_encode($data), JSON_HEX_TAG);
    // Token hanya dikirim ke origin situs ini, jadi situs lain yang membuka popup tidak menerimanya.
    echo <<<HTML
<!DOCTYPE html><html><body><script>
(function () {
  var situs = "https://sanomatrassehat.com";
  window.addEventListener("message", function kirim(e) {
    if (e.origin !== situs) return;
    window.removeEventListener("message", kirim);
    window.opener.postMessage($pesan, situs);
  });
  window.opener.postMessage("authorizing:github", situs);
})();
</script></body></html>
HTML;
    exit;
}

$code = $_GET['code'] ?? '';
$state = $_GET['state'] ?? '';
$cookie = $_COOKIE['decap_oauth_state'] ?? '';
if (!is_string($code) || $code === '' || !is_string($state) || !is_string($cookie) || $cookie === '' || !hash_equals($cookie, $state)) {
    selesai('error', ['message' => 'Sesi login tidak cocok atau kedaluwarsa, coba login ulang.']);
}

$cfg = @include dirname(__DIR__, 2) . '/cms-oauth.php';
if (empty($cfg['client_id']) || empty($cfg['client_secret'])) {
    selesai('error', ['message' => 'Kredensial OAuth CMS belum diisi di server.']);
}

$ch = curl_init('https://github.com/login/oauth/access_token');
curl_setopt_array($ch, [
    CURLOPT_POSTFIELDS => http_build_query([
        'client_id' => $cfg['client_id'], 'client_secret' => $cfg['client_secret'], 'code' => $code,
    ]),
    CURLOPT_HTTPHEADER => ['Accept: application/json'],
    CURLOPT_USERAGENT => 'decap-oauth',
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
]);
$res = json_decode((string) curl_exec($ch), true);
if (empty($res['access_token'])) {
    selesai('error', ['message' => 'GitHub tidak memberi token, coba login ulang.']);
}
selesai('success', ['token' => $res['access_token'], 'provider' => 'github']);
