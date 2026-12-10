const bcrypt = require("bcryptjs");
const db = require("./config/database");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Aguarda o banco aceitar conexões
const waitForDatabase = async ({ retries = 30, delayMs = 2000 } = {}) => {
    for (let tentativa = 1; tentativa <= retries; tentativa++) {
        try {
            await db.query("SELECT 1");
            console.log("Conexão com o banco estabelecida.");
            return;
        } catch (error) {
            console.log(
                `Aguardando o banco (${tentativa}/${retries}): ${error.code || error.message}`
            );
            if (tentativa === retries) {
                throw error;
            }
            await sleep(delayMs);
        }
    }
};

// Garante a existência do usuário padrão da cozinha
const ensureKitchenUser = async () => {
    const email = "cozinha@cozinha";
    const senha = "cozinha";

    const [usuarios] = await db.query(
        "SELECT id FROM usuarios WHERE email = ? LIMIT 1",
        [email]
    );

    if (usuarios.length > 0) {
        return false;
    }

    const senhaHash = await bcrypt.hash(senha, 10);
    await db.query(
        "INSERT INTO usuarios (nome, email, senha, tipo) VALUES (?, ?, ?, 'cozinha')",
        ["Cozinha", email, senhaHash]
    );
    console.log("Usuário padrão da cozinha criado.");
    return true;
};

module.exports = { waitForDatabase, ensureKitchenUser };