#!/usr/bin/env bash
# Envia site-out pra Hostinger por FTP criptografado, sem apagar nada do servidor.
# A conexão (servidor, senha e certificado) fica em ftp-conexao.sh. Os instaladores vão por enviar-instaladores.sh.
set -euo pipefail

# Junta as nossas regras (página 404 e www → principal) no .htaccess que já existe no servidor, entre marcas,
# sem mexer no resto. $1 = o que está no servidor (pode não existir), $2 = nossas regras. Escreve na saída.
juntar_htaccess() {
  local ini='# INICIO Study Quest' fim='# FIM Study Quest'
  printf '%s\n' "$ini"; cat "$2"; printf '%s\n' "$fim"
  if [ -s "$1" ]; then
    # Tira a versão anterior das nossas regras e as linhas vazias do começo.
    tr -d '\r' < "$1" | awk -v i="$ini" -v f="$fim" '$0==i{p=1;next} $0==f{p=0;next} !p' | sed '/./,$!d' | { read -r l && { printf '\n%s\n' "$l"; cat; }; } || true
  fi
}
if [ "${1:-}" = "--juntar" ]; then juntar_htaccess "$2" "$3"; exit 0; fi

source "$(dirname "$0")/ftp-conexao.sh"
ftp "mirror -R --verbose=1 --parallel=4 ${ORIGEM:-site-out} $pasta"

# O .htaccess vai por último e só se der para ler o que já está lá: sem certeza, não troca nada.
regras="$(dirname "$0")/../apps/site/htaccess.txt"
tmp=$(mktemp -d)
# Tenta ler direto: alguns servidores escondem da lista os arquivos que começam com ponto.
# Só segue sem o arquivo quando o servidor responde 550 (não existe).
if ! ftp "get $pasta/.htaccess -o $tmp/atual" 2> "$tmp/erro"; then
  if grep -q '550' "$tmp/erro"; then rm -f "$tmp/atual"
  else
    cat "$tmp/erro"
    echo "::warning::Não deu para ler o .htaccess do servidor: ele ficou como estava."
    exit 0
  fi
fi
juntar_htaccess "$tmp/atual" "$regras" > "$tmp/novo"
if cmp -s "$tmp/atual" "$tmp/novo"; then echo ".htaccess já está em dia"; exit 0; fi
ftp "put $tmp/novo -o $pasta/.htaccess"
# Se o site parar de abrir com as regras novas, volta o arquivo de antes.
sleep 5
codigo=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 https://studyquestapp.com.br/ || true)
if [[ "$codigo" == 5* ]]; then
  if [ -e "$tmp/atual" ]; then ftp "put $tmp/atual -o $pasta/.htaccess"; else ftp "rm $pasta/.htaccess"; fi
  echo "::error::O site respondeu $codigo com as regras novas: voltei o .htaccess de antes."
  exit 1
fi
echo ".htaccess atualizado (site respondeu ${codigo:-nada})"
