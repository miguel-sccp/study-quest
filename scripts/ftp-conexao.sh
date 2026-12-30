# Conexão com a Hostinger por FTP criptografado. É lido por enviar-ftp.sh e enviar-instaladores.sh (source).
# FTP_CERT_NOME: nome que o certificado do servidor tem (ele não usa o nosso domínio).
# FTP_CERT_SHA1: digital do certificado, só quando ele é próprio do servidor.
# Deixa prontos: ftp "comandos do lftp" e $pasta (a pasta do site no servidor).
host="${FTP_HOST%%:*}"; porta=21
[[ "$FTP_HOST" == *:* ]] && porta="${FTP_HOST##*:}"
extra=""
if [ -n "${FTP_CERT_NOME:-}" ]; then
  # Conecta no mesmo servidor, mas exige o nome que está no certificado.
  ip=$(getent ahostsv4 "$host" | awk 'NR==1{print $1}')
  [ -n "$ip" ] || { echo "::error::Não achei o servidor do FTP"; exit 1; }
  echo "$ip $FTP_CERT_NOME" | sudo tee -a /etc/hosts >/dev/null
  host="$FTP_CERT_NOME"
elif [ -n "${FTP_CERT_SHA1:-}" ]; then
  digital=$(printf '%s' "$FTP_CERT_SHA1" | tr -d ': ' | tr 'a-f' 'A-F' | sed 's/../&:/g; s/:$//')
  extra="set ssl:verify-certificate/$digital no;"
fi

export LFTP_PASSWORD="$FTP_PASSWORD"
opcoes="set cmd:fail-exit true; set ftp:ssl-force true; set ftp:ssl-protect-data true; set ftp:prefer-epsv false; $extra set net:max-retries 3; set net:timeout 30;"
pasta="${FTP_DIR:-public_html}"
ftp() { lftp --env-password -u "$FTP_USER" -p "$porta" "$host" -e "$opcoes $1; bye"; }
