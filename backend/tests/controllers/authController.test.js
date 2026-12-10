jest.mock("../../src/config/database", () => ({
    query: jest.fn()
}));

const db = require("../../src/config/database");
const { register } = require("../../src/controllers/authController");

const createResponse = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

describe("authController.register", () => {
    beforeEach(() => {
        db.query.mockReset();
    });

    // Verifica que campos obrigatórios ausentes são rejeitados sem consultar o banco.
    test("rejeita cadastro sem campos obrigatórios", async () => {
        const res = createResponse();

        await register({ body: { nome: "Ana" } }, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            error: "Nome, e-mail e senha são obrigatórios."
        });
        expect(db.query).not.toHaveBeenCalled();
    });

    // Verifica o tamanho mínimo do nome informado no cadastro.
    test("rejeita nome com menos de dois caracteres", async () => {
        const res = createResponse();

        await register({
            body: { nome: " A ", email: "ana@example.com", senha: "senha123" }
        }, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            error: "O nome deve ter pelo menos 2 caracteres."
        });
        expect(db.query).not.toHaveBeenCalled();
    });

    // Verifica o tamanho mínimo da senha informada no cadastro.
    test("rejeita senha com menos de seis caracteres", async () => {
        const res = createResponse();

        await register({
            body: { nome: "Ana", email: "ana@example.com", senha: "12345" }
        }, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            error: "A senha deve ter pelo menos 6 caracteres."
        });
        expect(db.query).not.toHaveBeenCalled();
    });

    // Verifica normalização dos dados, hash da senha e resposta de cadastro segura.
    test("normaliza nome e e-mail, armazena hash e retorna cadastro sem senha", async () => {
        db.query
            .mockResolvedValueOnce([[]])
            .mockResolvedValueOnce([{ insertId: 7 }])
            .mockResolvedValueOnce([[
                { id: 7, nome: "Ana Silva", email: "ana@example.com", tipo: "cliente" }
            ]]);
        const res = createResponse();

        await register({
            body: {
                nome: "  Ana Silva  ",
                email: "  ANA@EXAMPLE.COM ",
                senha: "senha123"
            }
        }, res);

        expect(db.query).toHaveBeenNthCalledWith(
            1,
            "SELECT id FROM usuarios WHERE email = ? LIMIT 1",
            ["ana@example.com"]
        );
        const [, insertParams] = db.query.mock.calls[1];
        expect(insertParams[0]).toBe("Ana Silva");
        expect(insertParams[1]).toBe("ana@example.com");
        expect(insertParams[2]).not.toBe("senha123");
        expect(insertParams[2]).toMatch(/^\$2[aby]\$/);

        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.json).toHaveBeenCalledWith({
            message: "Cadastro realizado com sucesso.",
            usuario: { id: 7, nome: "Ana Silva", email: "ana@example.com", tipo: "cliente" }
        });
    });
});
