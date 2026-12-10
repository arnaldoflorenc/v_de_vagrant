jest.mock("../../src/config/database", () => ({
    query: jest.fn()
}));

const db = require("../../src/config/database");
const {
    get_pedido,
    atualiza_pedido,
    post_pedido
} = require("../../src/controllers/pedidoController");

const createResponse = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

describe("pedidoController", () => {
    beforeEach(() => {
        db.query.mockReset();
    });

    // Verifica que a consulta exige um usuário válido e não acessa o banco se faltar.
    test("rejeita consulta de pedidos sem usuário válido", async () => {
        const res = createResponse();

        await get_pedido({ query: {} }, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            error: "Usuário inválido para consulta de pedidos."
        });
        expect(db.query).not.toHaveBeenCalled();
    });

    // Verifica que pedido inexistente retorna 404 ao tentar atualizar seu status.
    test("retorna 404 quando o pedido a atualizar não existe", async () => {
        db.query.mockResolvedValueOnce([{ affectedRows: 0 }]);
        const res = createResponse();

        await atualiza_pedido({ body: { id: 999, value: "finalizado" } }, res);

        expect(db.query).toHaveBeenCalledWith(
            "UPDATE pedidos SET value = ? WHERE id = ?",
            ["finalizado", 999]
        );
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ error: "Pedido não encontrado." });
    });

    // Verifica que o pedido é persistido com os dados enviados e retorna seu novo ID.
    test("cria pedido e retorna o identificador gerado", async () => {
        db.query.mockResolvedValueOnce([{ insertId: 21 }]);
        const res = createResponse();

        await post_pedido({
            body: {
                id_usuario: 12,
                data_pedido: "2026-12-10",
                hora_pedido: "12:30:00",
                content: "Café"
            }
        }, res);

        expect(db.query).toHaveBeenCalledWith(
            "INSERT INTO pedidos (usuario_id, data_pedido, hora_pedido, content) VALUES (?, ?, ?, ?)",
            [12, "2026-12-10", "12:30:00", "Café"]
        );
        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.json).toHaveBeenCalledWith({
            message: "Pedido criado com sucesso",
            id: 21
        });
    });
});
