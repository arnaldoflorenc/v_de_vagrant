// O dotenv precisa ser carregado antes de qualquer módulo que leia process.env
require("dotenv").config();

const app = require("./app");
const { waitForDatabase, ensureKitchenUser } = require("./bootstrap");

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    try {
        await waitForDatabase();
        await ensureKitchenUser();

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Backend rodando na porta ${PORT}`);
        });
    } catch (error) {
        console.error("Erro ao iniciar o backend:", error);
        process.exit(1);
    }
};

startServer();