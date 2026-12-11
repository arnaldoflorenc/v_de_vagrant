const { defineConfig } = require('@playwright/test');
// Configuração do Playwright para os testes E2E de e2e/tests.
module.exports = defineConfig({
  // Pasta onde o Playwright procura os arquivos *.spec.js.
  testDir: './tests',
  // Tempo máximo (em ms) de cada teste. 30 s cobrem cadastro, login e pedidos com folga, mas
  // ainda fazem um travamento (ex.: Ingress fora do ar) falhar rápido.
  timeout: 30000,
  // O GitHub Actions define CI=true automaticamente. No CI, um teste que falhar é repetido 1 vez
  // para absorver instabilidades pontuais (ex.: Ingress ainda estabilizando). Localmente não há
  // repetição, para a falha aparecer na hora.
  retries: process.env.CI ? 1 : 0,
  // "list" imprime uma linha por teste no terminal. "html" gera o relatório navegável em
  // playwright-report/ (publicado como artefato pelo workflow). open: 'never' impede que ele
  // tente abrir o navegador ao final, o que travaria a execução no CI.
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    // Endereço base da aplicação. Os testes usam caminhos relativos, como '/' e '/healthz'.
    // Por padrão é o host do Ingress (http://pedidos.local); defina E2E_BASE_URL para apontar
    // para outro endereço (ex.: http://127.0.0.1 ao usar "minikube tunnel").
    baseURL: process.env.E2E_BASE_URL || 'http://pedidos.local',
  },
});