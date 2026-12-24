#!/usr/bin/env bash
# Unggah dist/ ke public_html hosting lewat FTPS. Butuh FTP_HOST, FTP_USER, FTP_PASSWORD; FTP_DIR opsional.
set -euo pipefail
: "${FTP_HOST:?}" "${FTP_USER:?}" "${FTP_PASSWORD:?}"
# Build setengah jadi tidak boleh menimpa situs.
test -s dist/index.html
test -s dist/sitemap.xml

export LFTP_PASSWORD="$FTP_PASSWORD"
ftp() {
  lftp --env-password -u "$FTP_USER" "$FTP_HOST" -e "
    set cmd:fail-exit yes; set ftp:ssl-force yes; set ftp:ssl-protect-data yes;
    set ftp:list-options -a; set xfer:use-temp-file yes; set net:max-retries 3; set net:timeout 30;
    $1; bye"
}

# mirror --delete di folder yang salah menghapus berkas lain, jadi folder tujuan harus sudah berisi situs ini.
dir=''
for calon in ${FTP_DIR:-public_html . domains/sanomatrassehat.com/public_html}; do
  if ftp "cls '$calon/sitemap.xml' '$calon/admin/config.yml'" >/dev/null 2>&1; then dir="$calon"; break; fi
done
[ -n "$dir" ] || { echo "Folder situs tidak ditemukan di FTP, atau login gagal. Isi variabel FTP_DIR." >&2; exit 1; }

# Aset bernama sidik jadi naik dulu, baru HTML yang menunjuknya.
ftp "mirror -R dist/assets '$dir/assets'"
ftp "mirror -R --transfer-all --delete --exclude .well-known/ dist/ '$dir'"
