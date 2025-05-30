// swagger.js
const swaggerJSDoc = require("swagger-jsdoc");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "GRE Flashcards API",
      version: "1.0.0",
      description: "Generate or fetch GRE flashcards via cache/AI",
    },
    servers: [{ url: `http://localhost:${process.env.PORT || 3000}` }],
  },
  // point to the files where you document your endpoints with JSDoc
  apis: ["./server.js"],
};

module.exports = swaggerJSDoc(options);
