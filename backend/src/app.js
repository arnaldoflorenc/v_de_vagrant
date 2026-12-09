const express = require("express");
const cors = require("cors");

const db = require("./config/database");
const authRoutes = require("./Routes/authRoutes");
const pedidoRoutes = require("./Routes/pedidoRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        message: "Backend funcionando!"
    });
});

// Liveness: o processo está de pé (não consulta o banco).
app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});

// Readiness: o backend consegue falar com o banco.
app.get("/ready", async (req, res) => {
    try {
        await db.query("SELECT 1");
        res.json({ status: "ready" });
    } catch (error) {
        console.error("Banco indisponível:", error.message);
        res.status(503).json({ status: "unavailable" });
    }
});

app.use("/api", authRoutes);
app.use("/cozinha", pedidoRoutes);

app.get("/usuarios", async (req, res) => {
    try {
        // Nunca devolver a coluna "senha" (hash bcrypt).
        const [usuarios] = await db.query(
            "SELECT id, nome, email, tipo FROM usuarios"
        );

        res.json(usuarios);
    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Erro ao consultar banco de dados"
        });
    }
});

module.exports = app;