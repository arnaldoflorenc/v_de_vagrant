const path = require("node:path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env.test"), override: true });

const request = require("supertest");
const db = require("../../src/config/database");
const app = require("../../src/app");

const runId = `${Date.now()}-${process.pid}`;
const createdEmails = [];

const registerUser = async (label) => {
    const email = `integration-${runId}-${label}@example.test`;
    createdEmails.push(email);

    const response = await request(app)
        .post("/api/register")
        .send({ nome: "Usuário de integração", email, senha: "senha123" });

    expect(response.status).toBe(201);
    return { email, usuario: response.body.usuario };
};

describe("Integração da API com MySQL", () => {
    let databaseReady = false;

    beforeAll(async () => {
        if (!process.env.DB_NAME || !process.env.DB_NAME.endsWith("_test")) {
            throw new Error(
                "Testes de integração cancelados: configure DB_NAME com sufixo _test em backend/.env.test."
            );
        }

        await db.query("SELECT 1");
        const [tables] = await db.query("SHOW TABLES LIKE 'usuarios'");

        if (tables.length === 0) {
            throw new Error(
                "Banco de teste sem schema. Execute backend/tests/integration/schema.sql antes dos testes."
            );
        }

        databaseReady = true;
    });

    afterAll(async () => {
        if (databaseReady && createdEmails.length > 0) {
            const placeholders = createdEmails.map(() => "?").join(", ");
            await db.query(
                `DELETE FROM pedidos WHERE usuario_id IN (SELECT id FROM usuarios WHERE email IN (${placeholders}))`,
                createdEmails
            );
            await db.query(
                `DELETE FROM usuarios WHERE email IN (${placeholders})`,
                createdEmails
            );
        }

        await db.end();
    });

    // Verifica cadastro e login reais, incluindo persistência de usuário e ocultação do hash.
    test("cadastra usuário e autentica as credenciais salvas", async () => {
        const email = `integration-${runId}-auth@example.test`;
        createdEmails.push(email);

        const cadastro = await request(app)
            .post("/api/register")
            .send({ nome: "Teste de integração", email, senha: "senha123" });

        expect(cadastro.status).toBe(201);
        expect(cadastro.body.usuario.email).toBe(email);
        expect(cadastro.body.usuario).not.toHaveProperty("senha");

        const login = await request(app)
            .post("/api/login")
            .send({ email, senha: "senha123" });

        expect(login.status).toBe(200);
        expect(login.body.usuario.id).toBe(cadastro.body.usuario.id);
        expect(login.body.usuario).not.toHaveProperty("senha");
    });

    // Verifica gravação no MySQL e listagem do pedido pela rota da API.
    test("cria e lista pedido persistido para o cliente", async () => {
        const { usuario } = await registerUser("create-list");
        const pedido = {
            id_usuario: usuario.id,
            data_pedido: "2026-12-10",
            hora_pedido: "12:30:00",
            content: "Pedido de integração"
        };

        const criado = await request(app).post("/cozinha/pedidos").send(pedido);

        expect(criado.status).toBe(201);
        expect(criado.body.id).toBeDefined();

        const lista = await request(app)
            .get("/cozinha/pedidos/")
            .query({ userId: usuario.id });

        expect(lista.status).toBe(200);
        expect(lista.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: criado.body.id,
                    usuario_id: usuario.id,
                    content: pedido.content,
                    value: "pendente"
                })
            ])
        );
    });

    // Verifica que a atualização de status é gravada no banco e refletida na consulta.
    test("atualiza status do pedido persistido", async () => {
        const { usuario } = await registerUser("update");
        const criado = await request(app)
            .post("/cozinha/pedidos")
            .send({
                id_usuario: usuario.id,
                data_pedido: "2026-12-10",
                hora_pedido: "12:30:00",
                content: "Pedido para atualizar"
            });

        expect(criado.status).toBe(201);

        const atualizado = await request(app)
            .put("/cozinha/pedidos")
            .send({ id: criado.body.id, value: "em produção" });

        expect(atualizado.status).toBe(200);

        const lista = await request(app)
            .get("/cozinha/pedidos/")
            .query({ userId: usuario.id });

        expect(lista.status).toBe(200);
        expect(lista.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: criado.body.id,
                    value: "em produção"
                })
            ])
        );
    });
});
