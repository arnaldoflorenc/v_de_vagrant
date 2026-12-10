# Sistema de pedidos — Projeto 3 (Minikube)

Sistema de pedidos (tipo comanda de cozinha) executado em containers no **Minikube**:

- **Frontend** — React servido por NGINX, com 3 réplicas
- **Backend** — Node.js + Express (API REST), com 1 réplica
- **Banco de dados** — MySQL, com 1 réplica e volume persistente
- **Entrada** — Ingress NGINX

Clientes se cadastram/logam, criam pedidos e acompanham o status (`pendente` → `em produção` → `finalizado`); um usuário do tipo `cozinha` visualiza e atualiza todos os pedidos.

## Arquitetura

Os manifests em `k8s/` criam os Deployments, Services, volume persistente e Ingress no namespace `pedidos`. O Service do frontend distribui as requisições entre os três Pods.

## Pré-requisitos

- Docker instalado e em execução
- [Minikube](https://minikube.sigs.k8s.io/docs/start/) e `kubectl` instalados
- Node.js e npm para executar os testes localmente
- MySQL 8 em execução para executar os testes de integração localmente
- Acesso à internet para baixar as imagens base na primeira execução

## Inicialização no Minikube

Na raiz do repositório, inicie o cluster usando o driver Docker e habilite o controlador NGINX do Ingress:

```bash
minikube start --driver=docker
minikube addons enable ingress
```

Construa as imagens dentro do ambiente do Minikube. As tags precisam corresponder às imagens declaradas nos Deployments:

```bash
minikube image build -t pedidos-backend:v1 ./backend
minikube image build -t pedidos-frontend:v1 ./frontend
```

Crie primeiro o namespace e, depois, aplique os outros manifests:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/
```

Espere os Deployments ficarem disponíveis e confira os Pods e o Ingress:

```bash
kubectl wait --for=condition=available deployment --all -n pedidos --timeout=180s
kubectl get pods -n pedidos
kubectl get ingress -n pedidos
```

Para acessar a aplicação pelo Ingress, obtenha o IP do Minikube:

```bash
minikube ip
```

Na máquina host, associe esse IP ao hostname `pedidos.local` no arquivo `hosts` do sistema (no Linux e macOS, `/etc/hosts`; no Windows, `C:\Windows\System32\drivers\etc\hosts`). Depois, abra [http://pedidos.local](http://pedidos.local).

Para parar o cluster sem remover os dados:

```bash
minikube stop
```

As credenciais definidas em `k8s/database-secret.yaml` são apenas para desenvolvimento local. Não use senhas reais nesse arquivo nem publique credenciais de produção no repositório.

## Usuário padrão

No primeiro start do backend, um usuário da cozinha é criado automaticamente caso não exista:

- **E-mail:** `cozinha@cozinha`
- **Senha:** `cozinha`

Use essas credenciais para acessar a visão de cozinha (`tipo = 'cozinha'`), que lista e atualiza todos os pedidos. Novos cadastros feitos pela tela inicial são sempre criados com `tipo = 'cliente'`.

## Estrutura do projeto

```
.
├── docker-compose.yml   # Ambiente local opcional com Docker Compose
├── db/
│   └── schema.sql       # Schema do banco de dados
├── k8s/                 # Manifests do Minikube/Kubernetes
├── backend/
│   ├── src/
│   │   ├── server.js            # Ponto de entrada da API Express
│   │   ├── config/database.js   # Pool de conexão MySQL (mysql2)
│   │   ├── Routes/               # Definição das rotas (auth, pedidos)
│   │   └── controllers/          # Regras de negócio (auth, pedidos)
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.jsx               # Roteamento simples por tipo de usuário
    │   ├── pages/                # HomePage (login/cadastro), PedidosPage, KitchenPage
    │   └── services/api.js       # Helper de fetch para a API
    └── package.json
```

## API (backend)

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/register` | Cadastra um novo cliente |
| `POST` | `/api/login` | Autentica um usuário |
| `GET` | `/cozinha/pedidos/` | Lista pedidos (todos, se `tipo` for `cozinha`/`admin`; ou apenas do `userId`) |
| `POST` | `/cozinha/pedidos` | Cria um novo pedido |
| `PUT` | `/cozinha/pedidos` | Atualiza o status de um pedido |
| `GET` | `/usuarios` | Lista todos os usuários cadastrados |

## Banco de dados

O schema (`db/schema.sql`) cria o banco com duas tabelas:

- **`usuarios`**: `id`, `nome`, `email`, `senha` (hash bcrypt), `tipo` (`cliente` \| `cozinha` \| `admin`)
- **`pedidos`**: `id`, `usuario_id` (FK para `usuarios`), `data_pedido`, `hora_pedido`, `content`, `value` (status do pedido)

O script também cria um usuário MySQL, usado pelo backend para se conectar ao banco a partir da rede.

## Testes

O backend tem 7 testes unitários e 3 testes de integração. Os testes de integração usam a API Express e um MySQL real. Nenhum deles exige que o Minikube esteja iniciado.

### Testes unitários

Os testes unitários simulam o acesso ao banco e podem ser executados sem MySQL:

```bash
cd backend
npm ci
npm test
```

### Testes de integração

Inicie o serviço MySQL local antes de preparar o banco. Em Linux com systemd:

```bash
sudo systemctl start mysql
```

Em macOS com Homebrew:

```bash
brew services start mysql
```

No Windows, inicie o serviço MySQL pelo aplicativo **Serviços**. Confirme que o servidor está acessível na máquina e na porta configurada em `backend/.env.test.example` (por padrão, `127.0.0.1:3306`).

Na raiz do repositório, crie um banco exclusivo para testes, suas tabelas e o usuário de integração. O comando pede a senha da conta administrativa do MySQL:

```bash
mysql -u root -p < backend/tests/integration/schema.sql
cp backend/.env.test.example backend/.env.test
```

O schema cria o banco `pedidos_test` e o usuário `integration_user`. O arquivo `backend/.env.test` contém os dados de conexão e é ignorado pelo Git. Se o servidor estiver em outro host ou porta, ajuste `DB_HOST` e `DB_PORT` nesse arquivo.

**Use somente um banco descartável de testes.** A configuração é protegida por uma verificação que exige que o nome do banco termine em `_test`. Durante a execução, os testes inserem usuários e pedidos; ao final, removem os registros criados.

Instale as dependências do backend e execute os testes:

```bash
cd backend
npm ci
npm run test:integration
```

Para executar as duas categorias:

```bash
npm test
npm run test:integration
```
