const { test, expect } = require('@playwright/test');

const novoCliente = () => ({
  nome: 'Cliente E2E',
  email: `e2e${Date.now()}${Math.floor(Math.random() * 1000)}@teste.com`,
  senha: 'senha123',
});

async function cadastrar(page, cliente) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cadastrar-se' }).click();
  await page.locator('input[name="nome"]').fill(cliente.nome);
  await page.locator('input[name="email"]').fill(cliente.email);
  await page.locator('input[name="senha"]').fill(cliente.senha);
  await page.locator('input[name="confirmarSenha"]').fill(cliente.senha);
  await page.getByRole('button', { name: 'Cadastrar', exact: true }).click();
  await expect(page.getByText('Cadastro realizado com sucesso')).toBeVisible();
}

async function login(page, email, senha) {
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="senha"]').fill(senha);
  await page.getByRole('button', { name: 'Fazer login' }).click();
}

async function criarPedido(page, prato) {
  await page
    .locator('li.cardapio-item', { hasText: prato })
    .getByRole('button', { name: '+', exact: true })
    .click();
  await page.getByRole('button', { name: 'Enviar para a cozinha' }).click();
}

test('cliente se cadastra, faz login e envia um pedido persistido', async ({ page }) => {
  const cliente = novoCliente();
  await cadastrar(page, cliente);
  await login(page, cliente.email, cliente.senha);

  await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
  await criarPedido(page, 'Pizza Marguerita');

  const pedido = page.locator('.pedido-item');
  await expect(pedido).toHaveCount(1);
  await expect(pedido).toContainText('1x Pizza Marguerita');
  await expect(pedido.locator('.status')).toHaveText('pendente');

  await page.getByRole('button', { name: 'Atualizar' }).click();
  await expect(pedido).toHaveCount(1);
  await expect(pedido).toContainText('1x Pizza Marguerita');
});

test('cozinha atualiza o status e o cliente enxerga a mudança', async ({ page }) => {
  const cliente = novoCliente();
  await cadastrar(page, cliente);
  await login(page, cliente.email, cliente.senha);
  await criarPedido(page, 'Coca-Cola');
  await expect(page.locator('.pedido-item')).toContainText('1x Coca-Cola');
  await page.getByRole('button', { name: 'Sair' }).click();

  await login(page, 'cozinha@cozinha', 'cozinha');
  await expect(page.getByRole('heading', { name: 'Pedidos da cozinha' })).toBeVisible();

  const ticket = page.locator('.order-ticket').filter({ hasText: '1x Coca-Cola' }).first();
  await ticket.getByRole('combobox').selectOption('em produção');
  await expect(ticket.getByRole('combobox')).toHaveValue('em produção');
  await page.getByRole('button', { name: 'Sair' }).click();

  await login(page, cliente.email, cliente.senha);
  await expect(page.locator('.pedido-item .status')).toHaveText('em produção');
});

test('Ingress balanceia as requisições entre os 3 pods do frontend', async ({ request }) => {
  const pods = new Set();
  for (let i = 0; i < 30; i++) {
    const resposta = await request.get('/healthz');
    expect(resposta.ok()).toBeTruthy();
    pods.add(resposta.headers()['x-served-by']);
  }
  expect(pods.size).toBe(3);
});