// config/swagger.js
const swaggerJSDoc = require("swagger-jsdoc");
const path = require("path");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "GRE Flashcards API",
      version: "1.0.0",
      description: "Generate or fetch GRE flashcards via cache/AI",
    },
  },
  apis: [path.join(__dirname, "../routes/*.js")],
};

module.exports = swaggerJSDoc(options);
