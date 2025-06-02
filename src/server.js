// server.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./config/swagger");

const flashcardsRouter = require("./routes/flashcards");

const app = express();
app.use(cors());
app.use(express.json());

// Swagger UI
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, { explorer: true })
);

// Routes
app.use("/", flashcardsRouter);

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`💡 GRE flashcard API listening on port ${PORT}`);
  console.log(`📚 Swagger UI at http://localhost:${PORT}/api-docs`);
});
