/*
 * Testes E2E (end-to-end) do sistema de pedidos.
 *
 * O que é exercitado: a aplicação inteira, do navegador até o banco de dados, do mesmo jeito
 * que um usuário real a usaria:
 *   Chromium -> Ingress NGINX -> Pods do frontend (NGINX + React) -> backend (Express) -> MySQL
 * Não há mocks: se algum componente da cadeia estiver quebrado, o teste falha.
 *
 * Pré-requisitos (providos pelo job "e2e" de .github/workflows/ci.yml):
 *   - Minikube com o addon "ingress" ativo e os manifests de k8s/ aplicados no namespace "pedidos";
 *   - o hostname "pedidos.local" resolvendo para o IP do Minikube (entrada no arquivo hosts);
 *   - o usuário padrão da cozinha (cozinha@cozinha / cozinha), criado pelo backend no primeiro
 *     start (backend/src/bootstrap.js).
 *
 * O endereço base vem de e2e/playwright.config.js (E2E_BASE_URL ou http://pedidos.local). Por isso
 * os testes usam caminhos relativos, como page.goto('/') e request.get('/healthz').
 *
 * Isolamento: cada teste cria o próprio cliente, com e-mail único. Assim os testes não dependem
 * uns dos outros nem de dados que já existam no banco, e podem ser repetidos quantas vezes
 * for preciso sem limpar nada.
 */
const { test, expect } = require('@playwright/test');

// Gera os dados de um cliente novo a cada chamada.
// O e-mail precisa ser único (timestamp + número aleatório) porque a coluna usuarios.email é
// UNIQUE: reutilizar um e-mail faria o cadastro falhar na segunda execução.
// Nome com 2+ caracteres e senha com 6+ são os mínimos exigidos por authController.register.
const novoCliente = () => ({
  nome: 'Cliente E2E',
  email: `e2e${Date.now()}${Math.floor(Math.random() * 1000)}@teste.com`,
  senha: 'senha123',
});

// Cadastra um cliente pela interface e confirma que o cadastro foi concluído.
// Fluxo: abre a tela inicial -> troca o formulário de login pelo de cadastro -> preenche nome,
// e-mail, senha e confirmação de senha -> envia.
// Os campos são localizados pelo atributo name (e não pelo placeholder) porque os formulários
// de login e de cadastro repetem os mesmos campos de e-mail e senha.
async function cadastrar(page, cliente) {
  // "/" é resolvido contra o baseURL (http://pedidos.local), ou seja, a requisição passa pelo Ingress.
  await page.goto('/');
  // Na tela inicial, "Cadastrar-se" alterna o formulário de login para o de cadastro.
  await page.getByRole('button', { name: 'Cadastrar-se' }).click();
  await page.locator('input[name="nome"]').fill(cliente.nome);
  await page.locator('input[name="email"]').fill(cliente.email);
  await page.locator('input[name="senha"]').fill(cliente.senha);
  await page.locator('input[name="confirmarSenha"]').fill(cliente.senha);
  // exact: true evita casar com outros botões cujo nome contenha "Cadastrar" (ex.: "Cadastrar-se").
  await page.getByRole('button', { name: 'Cadastrar', exact: true }).click();
  // O expect espera (com retentativa automática) a mensagem exibida depois que POST /api/register
  // responde com sucesso. Só seguimos adiante quando o usuário já está gravado no MySQL.
  // Depois do cadastro a própria tela volta para o formulário de login.
  await expect(page.getByText('Cadastro realizado com sucesso')).toBeVisible();
}

// Preenche e envia o formulário de login.
// Pressupõe que a tela de login está visível (estado inicial da aplicação, ou logo após um
// cadastro ou um logout). Não valida o resultado de propósito: cada teste confere a tela que
// espera ver em seguida (PedidosPage para o cliente, KitchenPage para a cozinha).
async function login(page, email, senha) {
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="senha"]').fill(senha);
  await page.getByRole('button', { name: 'Fazer login' }).click();
}

// Cria um pedido de 1 unidade do prato informado, na tela do cliente (PedidosPage).
// Clica em "+" no item do cardápio (o <li> que contém o nome do prato) e depois em
// "Enviar para a cozinha". O frontend monta o conteúdo como "1x <prato>" e grava o pedido com
// POST /cozinha/pedidos. O botão "-" não é confundido com "+" porque o nome é comparado exatamente.
async function criarPedido(page, prato) {
  await page
    .locator('li.cardapio-item', { hasText: prato })
    .getByRole('button', { name: '+', exact: true })
    .click();
  await page.getByRole('button', { name: 'Enviar para a cozinha' }).click();
}

// E2E 1 - Fluxo do cliente (caminho principal do sistema).
// Valida: cadastro -> login -> criação de pedido -> pedido realmente persistido no banco.
// Passos:
//   1. cadastra um cliente novo e faz login;
//   2. confirma que a tela de pedidos do cliente foi aberta;
//   3. pede 1 Pizza Marguerita;
//   4. confirma que o pedido aparece na lista com o status inicial "pendente";
//   5. clica em "Atualizar" e confirma que o pedido continua na lista.
test('cliente se cadastra, faz login e envia um pedido persistido', async ({ page }) => {
  const cliente = novoCliente();
  await cadastrar(page, cliente);
  await login(page, cliente.email, cliente.senha);

  // Só o cliente vê o título "Pedidos"; a cozinha vê "Pedidos da cozinha". Confirma, portanto,
  // que o login funcionou e que o usuário foi levado à tela correta para o seu tipo.
  await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
  await criarPedido(page, 'Pizza Marguerita');

  // A lista mostra apenas os pedidos do próprio cliente (filtro por userId no backend). Como o
  // cliente é novo, deve haver exatamente 1 item, com o conteúdo e o status esperados.
  const pedido = page.locator('.pedido-item');
  await expect(pedido).toHaveCount(1);
  await expect(pedido).toContainText('1x Pizza Marguerita');
  await expect(pedido.locator('.status')).toHaveText('pendente');

  // Logo após enviar, a lista é montada com o estado local do React, o que não prova nada sobre
  // o banco. "Atualizar" refaz GET /cozinha/pedidos no backend: se o pedido continuar na lista,
  // ele veio do MySQL, ou seja, foi persistido de verdade.
  await page.getByRole('button', { name: 'Atualizar' }).click();
  await expect(pedido).toHaveCount(1);
  await expect(pedido).toContainText('1x Pizza Marguerita');
});

// E2E 2 - Fluxo entre dois perfis: cliente e cozinha.
// Valida: o pedido criado pelo cliente chega à cozinha, a cozinha muda o status e o cliente
// enxerga o novo status ao entrar de novo.
// Passos:
//   1. um cliente novo se cadastra, faz login e cria um pedido; depois sai;
//   2. a cozinha (usuário padrão) faz login e localiza o pedido no painel;
//   3. a cozinha muda o status para "em produção"; depois sai;
//   4. o mesmo cliente entra de novo e vê o pedido "em produção".
test('cozinha atualiza o status e o cliente enxerga a mudança', async ({ page }) => {
  const cliente = novoCliente();
  await cadastrar(page, cliente);
  await login(page, cliente.email, cliente.senha);
  await criarPedido(page, 'Coca-Cola');
  await expect(page.locator('.pedido-item')).toContainText('1x Coca-Cola');
  // "Sair" apenas limpa o usuário no estado do React e volta para a tela de login.
  await page.getByRole('button', { name: 'Sair' }).click();

  // Login com o usuário padrão da cozinha, criado pelo backend no primeiro start.
  await login(page, 'cozinha@cozinha', 'cozinha');
  await expect(page.getByRole('heading', { name: 'Pedidos da cozinha' })).toBeVisible();

  // A cozinha vê os pedidos de TODOS os clientes, inclusive os de execuções anteriores, e o
  // backend os ordena do mais recente para o mais antigo (ORDER BY data_pedido DESC, id DESC).
  // Por isso o primeiro ticket com este conteúdo é o que acabamos de criar.
  const ticket = page.locator('.order-ticket').filter({ hasText: '1x Coca-Cola' }).first();
  // O status é um <select> (role "combobox") com as opções: pendente, em produção, finalizado.
  await ticket.getByRole('combobox').selectOption('em produção');
  // A tela só troca o valor depois que o PUT /cozinha/pedidos responde com sucesso, então este
  // expect também garante que o backend aceitou e gravou a mudança.
  await expect(ticket.getByRole('combobox')).toHaveValue('em produção');
  await page.getByRole('button', { name: 'Sair' }).click();

  // A aplicação não guarda sessão (o usuário fica só em memória), então reentrar força o
  // frontend a buscar os pedidos no backend. Se o status aparece, ele está salvo no banco.
  await login(page, cliente.email, cliente.senha);
  await expect(page.locator('.pedido-item .status')).toHaveText('em produção');
});

// E2E 3 - Balanceamento de carga do frontend.
// Valida o requisito do projeto: 3 Pods de frontend balanceados pelo Ingress NGINX.
// Como funciona:
//   - "/healthz" é respondido pelo NGINX de cada Pod do frontend (frontend/nginx.conf.template);
//   - o mesmo arquivo define o header "X-Served-By: $hostname", e o hostname de um Pod é o
//     nome dele (ex.: frontend-7d9c...-abcde);
//   - o Ingress distribui as requisições entre os endpoints do Service "frontend" em round-robin.
// Se 30 requisições retornarem exatamente 3 valores diferentes no header, os 3 Pods estão
// recebendo tráfego. Usamos bem mais requisições que Pods para que o round-robin passe por todos.
// Usa a fixture "request" (cliente HTTP, sem navegador), pois só interessa o header da resposta.
test('Ingress balanceia as requisições entre os 3 pods do frontend', async ({ request }) => {
  const pods = new Set();
  for (let i = 0; i < 30; i++) {
    const resposta = await request.get('/healthz');
    expect(resposta.ok()).toBeTruthy();
    // Os nomes de header chegam em minúsculas no Playwright.
    pods.add(resposta.headers()['x-served-by']);
  }
  // Um Set descarta repetidos: o tamanho é o número de Pods distintos que responderam.
  expect(pods.size).toBe(3);
});