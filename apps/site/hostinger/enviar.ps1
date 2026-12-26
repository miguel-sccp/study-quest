# Envia o site do Study Quest para a Hostinger por FTP com criptografia (FTPS).
# Abra pelo ENVIAR-SITE.bat. Pergunta IP, usuário e senha; a senha nunca é gravada.
# Não apaga nada do servidor. Funciona no PowerShell 5.1, que já vem no Windows.
param([int]$Porta = 21)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Dominio = 'studyquestapp.com.br'
$Marca = 'studyquest-site.txt'
$Sufixo = '.antes-do-studyquest'
$Site = Join-Path $PSScriptRoot 'site'
$Config = Join-Path $PSScriptRoot 'servidor.txt'

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Net.ServicePointManager]::Expect100Continue = $false

# Conectando pelo IP, o nome no certificado (da Hostinger) nunca bate com o endereço: isso é aceito.
# Certificado vencido ou de emissor desconhecido só passa se a pessoa confirmar, e só aquele certificado.
Add-Type -TypeDefinition @'
using System.Net.Security;
using System.Security.Cryptography.X509Certificates;
public static class CertFtp {
  public static string Recusado = null;
  public static string RecusadoNome = null;
  public static string Aceito = null;
  public static bool Conferir(object s, X509Certificate c, X509Chain ch, SslPolicyErrors e) {
    if (c == null) return false;
    if ((e & ~SslPolicyErrors.RemoteCertificateNameMismatch) == SslPolicyErrors.None) return true;
    string id = c.GetCertHashString();
    if (id == Aceito) return true;
    Recusado = id; RecusadoNome = c.Subject;
    return false;
  }
  public static void Ligar() {
    System.Net.ServicePointManager.ServerCertificateValidationCallback = Conferir;
  }
}
'@ -IgnoreWarnings -WarningAction SilentlyContinue
[CertFtp]::Ligar()

function Sair([string]$texto, [string]$cor, [int]$codigo) {
  Write-Host ''
  Write-Host $texto -ForegroundColor $cor
  exit $codigo
}

function Pedido([string]$caminho, [string]$metodo) {
  $partes = ($caminho -split '/' | Where-Object { $_ } | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/'
  $r = [Net.FtpWebRequest][Net.WebRequest]::Create("ftp://${script:Servidor}:$Porta/$partes")
  $r.Method = $metodo
  $r.Credentials = $script:Credencial
  $r.EnableSsl = $true
  $r.UseBinary = $true
  $r.UsePassive = $true
  $r.KeepAlive = $true
  $r.Proxy = $null
  $r.Timeout = 30000
  $r.ReadWriteTimeout = 60000
  return $r
}

# Acha o WebException dentro do erro que o PowerShell embrulha.
function ErroFtp($registro) {
  $e = $registro.Exception
  while ($e -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }
  return $e
}
function CodigoFtp($registro) {
  $e = ErroFtp $registro
  if ($e -and $e.Response) { return [int]$e.Response.StatusCode }
  return 0
}

function Listar([string]$pasta) {
  $r = Pedido $pasta ([Net.WebRequestMethods+Ftp]::ListDirectory)
  $resp = $r.GetResponse()
  try {
    $leitor = New-Object IO.StreamReader($resp.GetResponseStream())
    $texto = $leitor.ReadToEnd()
  } finally { $resp.Close() }
  return @($texto -split "`r?`n" | Where-Object { $_ } | ForEach-Object { ($_.TrimEnd('/') -split '/')[-1] })
}

function CriarPasta([string]$pasta) {
  try { (Pedido $pasta ([Net.WebRequestMethods+Ftp]::MakeDirectory)).GetResponse().Close() }
  catch { if (@(550, 521) -notcontains (CodigoFtp $_)) { throw } } # já existe
}

function Enviar([byte[]]$bytes, [string]$destino) {
  for ($t = 1; ; $t++) {
    try {
      $r = Pedido $destino ([Net.WebRequestMethods+Ftp]::UploadFile)
      $saida = $r.GetRequestStream()
      try { $saida.Write($bytes, 0, $bytes.Length) } finally { $saida.Close() }
      $r.GetResponse().Close()
      return
    } catch {
      if ($t -ge 3) { throw }
      Start-Sleep -Seconds (2 * $t)
    }
  }
}

function Juntar([string]$a, [string]$b) { if ($a) { "$a/$b" } else { $b } }

Write-Host ''
Write-Host "  Enviar o site do Study Quest para $Dominio" -ForegroundColor Green
Write-Host ''
if (-not (Test-Path (Join-Path $Site 'index.html'))) {
  Sair 'Não achei a pasta "site" ao lado deste script. Extraia o ZIP inteiro e tente de novo.' Red 1
}

$salvo = @()
if (Test-Path $Config) { $salvo = @(Get-Content $Config -Encoding UTF8) }
function Perguntar([string]$texto) {
  do { $v = (Read-Host $texto).Trim() } until ($v)
  return $v
}
if ($salvo.Count -ge 2 -and $salvo[0] -and $salvo[1]) {
  # servidor.txt preenchido (1ª linha IP, 2ª usuário): só falta a senha.
  $respostaIp = $salvo[0].Trim()
  $usuario = $salvo[1].Trim()
  Write-Host "Servidor: $respostaIp   Usuário: $usuario"
  Write-Host '(para trocar, apague o arquivo servidor.txt desta pasta)' -ForegroundColor DarkGray
} else {
  $respostaIp = Perguntar 'IP do servidor FTP'
  $usuario = Perguntar 'Usuário do FTP'
}
$script:Servidor = $respostaIp -replace '^ftps?://', '' -replace '[/:].*$', ''

$raiz = $null
$tentativa = 1
$pedirSenha = $true
while ($null -eq $raiz) {
  if ($pedirSenha) {
    $senha = Read-Host 'Senha do FTP (não aparece enquanto digita)' -AsSecureString
    $script:Credencial = New-Object Net.NetworkCredential($usuario, $senha)
  }
  $pedirSenha = $true
  Write-Host 'Conectando...'
  try { $raiz = @(Listar '') }
  catch {
    if ([CertFtp]::Recusado -and [CertFtp]::Recusado -ne [CertFtp]::Aceito) {
      Write-Host "O Windows não reconhece o certificado de segurança deste servidor: $([CertFtp]::RecusadoNome)" -ForegroundColor Yellow
      Write-Host 'Confira se o IP é mesmo o que aparece no painel da Hostinger.'
      if ((Read-Host 'Se o IP estiver certo, digite SIM para continuar') -ne 'SIM') { Sair 'Nada foi enviado.' Yellow 1 }
      [CertFtp]::Aceito = [CertFtp]::Recusado
      $pedirSenha = $false
    } elseif ((CodigoFtp $_) -eq 530) {
      if ($tentativa -ge 3) { Sair 'Usuário ou senha recusados 3 vezes. Confira no painel da Hostinger, em Arquivos > Contas FTP.' Red 1 }
      $tentativa++
      Write-Host 'Usuário ou senha recusados. Tente a senha de novo.' -ForegroundColor Yellow
    } else {
      $e = ErroFtp $_
      if (-not $e) { $e = $_.Exception }
      Sair "Não consegui conectar em $($script:Servidor). Detalhe: $($e.Message)" Red 1
    }
  }
}
Set-Content -Path $Config -Value @($script:Servidor, $usuario) -Encoding UTF8
Write-Host 'Conectado!' -ForegroundColor Green

try {
  # O usuário pode abrir na conta inteira ou já dentro do public_html.
  if ($raiz -contains 'domains') {
    if (@(Listar 'domains') -notcontains $Dominio) {
      Sair "O domínio $Dominio ainda não foi adicionado nesta conta da Hostinger. Nada foi enviado." Red 1
    }
    $pasta = "domains/$Dominio/public_html"
  } elseif ($raiz -contains 'public_html') { $pasta = 'public_html' }
  else { $pasta = '' }
  $nomePasta = $pasta
  if (-not $pasta) { $nomePasta = 'a pasta em que o usuário abre' }
  Write-Host "Pasta do site: $nomePasta"

  # Alguns servidores respondem 450 quando a pasta está vazia. Qualquer outro erro para tudo.
  try { $jaTem = @(Listar $pasta) }
  catch { if ((CodigoFtp $_) -eq 450) { $jaTem = @() } else { throw } }

  if ($jaTem -notcontains $Marca) {
    $outros = @('index.php', 'index.html', 'index.htm', 'app', 'links' | Where-Object { $jaTem -contains $_ })
    if ($outros.Count) {
      Write-Host ''
      Write-Host "Já existe um site nessa pasta: $($outros -join ', ')" -ForegroundColor Yellow
      Write-Host "Se continuar, esses itens ganham o final '$Sufixo' (dá para voltar) e o Study Quest entra no lugar."
      if ((Read-Host 'Digite SIM para continuar') -ne 'SIM') { Sair 'Nada foi enviado.' Yellow 1 }
      foreach ($o in $outros) {
        $r = Pedido (Juntar $pasta $o) ([Net.WebRequestMethods+Ftp]::Rename)
        $r.RenameTo = $o + $Sufixo
        $r.GetResponse().Close()
      }
    }
    Enviar ([Text.Encoding]::ASCII.GetBytes("Study Quest`r`n")) (Juntar $pasta $Marca)
  }

  $base = (Get-Item $Site).FullName.TrimEnd('\', '/')
  $relativo = { param($i) $i.FullName.Substring($base.Length + 1).Replace('\', '/') }
  Get-ChildItem $Site -Recurse -Directory | Sort-Object { $_.FullName.Length } | ForEach-Object {
    CriarPasta (Juntar $pasta (& $relativo $_))
  }
  # Páginas por último: quem abrir o site durante o envio não pega página nova sem os arquivos dela.
  $arquivos = @(Get-ChildItem $Site -Recurse -File | Sort-Object { $_.Extension -eq '.html' }, FullName)
  $n = 0
  foreach ($a in $arquivos) {
    $n++
    $rel = & $relativo $a
    Write-Host ("[{0}/{1}] {2}" -f $n, $arquivos.Count, $rel)
    Enviar ([IO.File]::ReadAllBytes($a.FullName)) (Juntar $pasta $rel)
  }
} catch {
  $e = ErroFtp $_
  if (-not $e) { $e = $_.Exception }
  Sair "O envio parou: $($e.Message)`nPode abrir de novo; ele recomeça sem apagar nada." Red 1
}
Sair "Pronto! $($arquivos.Count) arquivos enviados. Abra https://$Dominio/ para ver." Green 0
