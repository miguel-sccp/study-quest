// Roda antes da primeira pintura: o app já abre no tema escolhido, sem piscar branco no escuro.
// Fica num arquivo separado porque a política de segurança da página não aceita script dentro do HTML.
// A regra é a mesma de src/lib/theme.ts e as cores são o --color-ink-900 de styles.css (topBar.test.ts confere).
(function () {
  var tema = null;
  try { tema = localStorage.getItem('sq-theme'); } catch (e) { /* sem armazenamento: fica no claro */ }
  var escuro = tema === 'dark' || (tema === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', escuro ? 'dark' : 'light');
  var barra = document.querySelector('meta[name="theme-color"]');
  if (barra) barra.setAttribute('content', escuro ? '#141b17' : '#ffffff');
})();
