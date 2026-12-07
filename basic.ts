import express, { type Request, type Response, type NextFunction } from "express";
import { todosRouter } from "./routes/todos.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// --- Middleware -------------------------------------------------------------

// Parses JSON request bodies so `req.body` is an object instead of undefined.
app.use(express.json());

// A tiny custom middleware: logs every request and how long it took.
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next(); // hand control to the next middleware/route
});

// --- Simple routes ----------------------------------------------------------

// GET /  -> plain text response
app.get("/", (_req, res) => {
  res.send("Hello from Express + TypeScript!");
});

// GET /health -> JSON response
app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

// GET /greet/:name?shout=true -> route params + query string
app.get("/greet/:name", (req: Request<{ name: string }>, res: Response) => {
  const { name } = req.params;
  const shout = req.query.shout === "true";
  const message = `Hello, ${name}!`;
  res.json({ message: shout ? message.toUpperCase() : message });
});

// --- Router: a group of related routes mounted under a prefix ---------------

app.use("/todos", todosRouter);

// --- 404 + error handling (must come last) ----------------------------------

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Error handlers have 4 args. Express 5 also forwards errors thrown in async routes here.
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
