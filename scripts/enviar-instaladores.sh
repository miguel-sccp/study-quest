#!/usr/bin/env bash
# Põe na Hostinger (.../baixar/) o instalador mais novo de cada sistema, para o site entregar os arquivos ele mesmo.
# Pega os arquivos da release pública, confere tamanho e digital, e só envia o que mudou.
# Cada arquivo sobe com nome provisório e troca de nome no fim: quem baixar no meio do envio recebe o antigo inteiro.
# O que está no ar fica anotado em baixar/versoes.json, que o site lê para mostrar versão e tamanho.
set -euo pipefail
aqui="$(cd "$(dirname "$0")" && pwd)"
REPO="${REPO:-miguel-sccp/study-quest-releases}"

# Das releases (JSON da API), a mais nova que tem o arquivo de cada sistema. Se o Mac falhar numa versão,
# o Mac continua na anterior e os outros seguem em frente.
escolher() {
  jq '
    def novo($re): [ .[] | select((.draft or .prerelease) | not) | select(.tag_name | test("^v[0-9]+(\\.[0-9]+)*$"))
        | . as $r | .assets[] | select(.state == "uploaded" and (.name | test($re)))
        | {versao: ($r.tag_name | ltrimstr("v")), url: .browser_download_url, bytes: .size, sha256: ((.digest // "") | ltrimstr("sha256:"))} ]
      | sort_by(.versao | split(".") | map(tonumber)) | last;
    [ ["win", "_x64-setup\\.exe$", "StudyQuest-Windows.exe"], ["apk", "^StudyQuest-[0-9][0-9.]*\\.apk$", "StudyQuest.apk"],
      ["linux", "_amd64\\.AppImage$", "StudyQuest-Linux.AppImage"], ["mac", "_universal\\.dmg$", "StudyQuest-Mac.dmg"] ] as $sistemas
    | . as $todas | reduce $sistemas[] as [$k, $re, $arquivo] ({};
        ($todas | novo($re)) as $n | if $n then .[$k] = $n + {arquivo: $arquivo} else . end)' "$1"
}
if [ "${1:-}" = "--escolher" ]; then escolher "$2"; exit 0; fi

source "$aqui/ftp-conexao.sh"
tmp=$(mktemp -d)
destino="$pasta/baixar"

# Troca o arquivo do servidor de uma vez. Alguns servidores não trocam por cima: aí tira o antigo antes.
trocar() { ftp "mv $destino/$1 $destino/$2" 2>/dev/null || ftp "rm -f $destino/$2; mv $destino/$1 $destino/$2"; }

curl -fsSL --retry 3 -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github+json" \
  "${API:-https://api.github.com}/repos/$REPO/releases?per_page=30" -o "$tmp/releases.json"
escolher "$tmp/releases.json" > "$tmp/quero.json"

ftp "mkdir -p -f $destino" || true
# 550 = ainda não existe (primeira vez). Outro erro para tudo: sem saber o que está lá, não mexe.
if ! ftp "get $destino/versoes.json -o $tmp/tem.json" 2> "$tmp/erro"; then
  if grep -q '550' "$tmp/erro"; then echo '{}' > "$tmp/tem.json"
  else cat "$tmp/erro"; echo "::error::Não deu para ler a lista de instaladores no servidor."; exit 1; fi
fi
jq -e 'type == "object"' "$tmp/tem.json" >/dev/null 2>&1 || echo '{}' > "$tmp/tem.json"
ftp "put $aqui/../apps/site/baixar/htaccess.txt -o $destino/.htaccess"

for k in win apk linux mac; do
  if ! jq -e --arg k "$k" '.[$k]' "$tmp/quero.json" >/dev/null; then echo "::warning::Nenhuma release tem o instalador de $k."; continue; fi
  item() { jq -r --arg k "$k" ".[\$k].$1" "$tmp/quero.json"; }
  nome=$(item arquivo); versao=$(item versao); bytes=$(item bytes); sha=$(item sha256)
  if jq -e --arg k "$k" --slurpfile q "$tmp/quero.json" '.[$k] | . != null and .versao == $q[0][$k].versao and .bytes == $q[0][$k].bytes and .sha256 == $q[0][$k].sha256' "$tmp/tem.json" >/dev/null; then
    echo "$nome já está na $versao"; continue
  fi
  echo "Enviando $nome $versao ($((bytes / 1048576)) MB)"
  curl -fsSL --retry 3 "$(item url)" -o "$tmp/$nome"
  [ "$(stat -c %s "$tmp/$nome")" = "$bytes" ] || { echo "::error::$nome veio com tamanho errado"; exit 1; }
  if [ -n "$sha" ]; then echo "$sha  $tmp/$nome" | sha256sum -c --quiet - || { echo "::error::$nome veio diferente do publicado"; exit 1; }; fi
  ftp "put $tmp/$nome -o $destino/envio-$nome"
  chegou=$(ftp "cls -s --block-size=1 $destino/envio-$nome" | awk 'NR==1{print $1}')
  [ "$chegou" = "$bytes" ] || { echo "::error::$nome chegou incompleto no servidor ($chegou de $bytes bytes)"; exit 1; }
  trocar "envio-$nome" "$nome"
  rm -f "$tmp/$nome"
  # Anota logo depois de cada um: se o próximo falhar, a lista continua dizendo a verdade.
  jq --arg k "$k" --slurpfile q "$tmp/quero.json" '.[$k] = ($q[0][$k] | del(.url))' "$tmp/tem.json" > "$tmp/novo.json"
  mv "$tmp/novo.json" "$tmp/tem.json"
  ftp "put $tmp/tem.json -o $destino/envio-versoes.json"
  trocar envio-versoes.json versoes.json
done
echo "No site:"; cat "$tmp/tem.json"
