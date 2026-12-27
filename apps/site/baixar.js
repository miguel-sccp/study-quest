// Telinha "quer baixar?" dos botões de download (index.html e links/index.html).
// Os instaladores ficam no próprio site, em baixar/, e a lista baixar/versoes.json diz a versão e o tamanho de cada um.
// Quem põe os arquivos lá é o scripts/enviar-instaladores.sh, sozinho, a cada versão.
// Se este arquivo não carregar, o botão continua sendo um link normal para o instalador.
window.SQBaixar = (() => {
  const RAIZ = new URL('.', document.currentScript.src).href;
  const TXT = {
    pt: { t: 'Baixar o Study\u00a0Quest para {p}?', arq: 'Arquivo {e}', v: 'versão ', n: 'Vem direto do nosso site e começa assim que você confirmar.', ok: 'Baixar', no: 'Agora não' },
    en: { t: 'Download Study\u00a0Quest for {p}?', arq: '{e} file', v: 'version ', n: 'It comes straight from our site and starts as soon as you confirm.', ok: 'Download', no: 'Not now' },
    es: { t: '¿Descargar Study\u00a0Quest para {p}?', arq: 'Archivo {e}', v: 'versión ', n: 'Viene directo de nuestro sitio y empieza en cuanto confirmes.', ok: 'Descargar', no: 'Ahora no' },
  };
  const SIS = {
    win: ['Windows', '.exe', 'StudyQuest-Windows.exe'],
    apk: ['Android', '.apk', 'StudyQuest.apk'],
    linux: ['Linux', '.AppImage', 'StudyQuest-Linux.AppImage'],
    mac: ['Mac', '.dmg', 'StudyQuest-Mac.dmg'],
  };
  const info = {}; // { win: { v, mb }, ... } depois que a lista chega
  const endereco = (k) => RAIZ + 'baixar/' + SIS[k][2] + (info[k] ? '?v=' + encodeURIComponent(info[k].v) : '');

  const versoes = fetch(RAIZ + 'baixar/versoes.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : {}))
    .then((lista) => {
      for (const k in SIS) {
        const x = lista && lista[k];
        if (x && /^[\d.]+$/.test(x.versao) && x.bytes > 0) info[k] = { v: x.versao, mb: Math.round(x.bytes / 1048576) };
      }
      return info;
    })
    .catch(() => info);

  let caixa;
  function montar() {
    const css = document.createElement('style');
    css.textContent = `
.sqb{width:min(420px,calc(100vw - 32px));margin:auto;padding:26px 24px 22px;border:1px solid var(--line);border-radius:22px;background:var(--card);color:var(--ink);font:inherit;text-align:center;box-shadow:0 30px 60px -24px rgba(6,30,18,.45)}
.sqb::backdrop{background:rgba(6,20,13,.5)}
.sqb svg{width:52px;height:52px;display:block;margin:0 auto 12px}
.sqb h2{font-family:var(--titulo,inherit);font-size:23px;line-height:1.2;letter-spacing:-.01em;font-weight:800;margin:0 0 8px;text-wrap:balance}
.sqb p{margin:0;color:var(--mute);font-size:15px;line-height:1.5;max-width:none;text-wrap:balance}
.sqb .d{color:var(--ink);font-weight:600;margin-bottom:4px}
.sqb .b{display:flex;gap:10px;margin-top:20px}
.sqb .b>*{flex:1;display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 16px;border-radius:var(--btn-r,999px);font-family:var(--titulo,inherit);font-size:17px;font-weight:600;line-height:1.2;text-decoration:none;cursor:pointer}
.sqb .ok{background:#157a4c;border:1px solid #157a4c;color:#fff}
.sqb .ok:hover{background:#11633e}
.sqb .no{background:none;border:1px solid var(--line);color:var(--ink)}
.sqb .no:hover{border-color:var(--g)}
.sqb .b>*:focus-visible{outline:3px solid color-mix(in srgb,var(--g) 60%,transparent);outline-offset:2px}
@media(prefers-reduced-motion:no-preference){.sqb[open]{animation:sqb .18s ease-out}@keyframes sqb{from{opacity:0;transform:translateY(8px)}}}
@media(max-width:380px){.sqb .b{flex-direction:column-reverse}}`;
    document.head.appendChild(css);
    caixa = document.createElement('dialog');
    caixa.className = 'sqb';
    caixa.setAttribute('aria-labelledby', 'sqb-t');
    caixa.innerHTML = '<div class="i"></div><h2 id="sqb-t"></h2><p class="d"></p><p class="n"></p><div class="b"><button type="button" class="no"></button><a class="ok" download></a></div>';
    document.body.appendChild(caixa);
    const fechar = () => caixa.close();
    caixa.querySelector('.no').addEventListener('click', fechar);
    // Fecha depois do clique, para o navegador já ter começado o download.
    caixa.querySelector('.ok').addEventListener('click', () => setTimeout(fechar, 0));
    // Tocar fora da telinha também fecha.
    caixa.addEventListener('click', (e) => {
      if (e.target !== caixa) return;
      const r = caixa.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fechar();
    });
  }

  function abrir(k, icone) {
    if (!caixa) montar();
    const x = TXT[document.documentElement.lang.slice(0, 2)] || TXT.pt;
    const [nome, ext] = SIS[k];
    const q = (s) => caixa.querySelector(s);
    q('.i').replaceChildren(...(icone ? [icone.cloneNode(true)] : []));
    q('h2').textContent = x.t.replace('{p}', nome);
    q('.d').textContent = x.arq.replace('{e}', ext) + (info[k] ? ' · ' + x.v + info[k].v + ' · ' + info[k].mb + ' MB' : '');
    q('.n').textContent = x.n;
    q('.no').textContent = x.no;
    q('.ok').textContent = x.ok;
    q('.ok').href = endereco(k);
    caixa.showModal();
    q('.ok').focus();
  }

  // Liga a telinha num botão de download (link normal que já aponta para o instalador).
  function ligar(el, k) {
    if (typeof HTMLDialogElement !== 'function') return; // navegador antigo: baixa direto
    el.setAttribute('aria-haspopup', 'dialog');
    el.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      abrir(k, el.querySelector('svg'));
    });
  }
  return { versoes, ligar };
})();
