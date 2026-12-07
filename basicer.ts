import express, { Request, Response } from "express";

const app = express();
app.use(express.json()); // parse JSON bodies

type User = { id: number; name: string };
let users: User[] = [
  { id: 1, name: "Alice" },
  { id: 2, name: "Bob" },
];

// ---------- async helpers ----------

// fake "database" delay
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getUsers(): Promise<User[]> {
  await wait(100);
  return users;
}

async function getUserById(id: number): Promise<User | undefined> {
  await wait(100);
  return users.find((u) => u.id === id);
}

// fetching from an external API
async function fetchTodo(id: number) {
  const res = await fetch(`https://jsonplaceholder.typicode.com/todos/${id}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ---------- endpoints ----------

app.get("/", (req: Request, res: Response) => {
  res.send("Hello World");
});

// GET all users
app.get("/users", async (req: Request, res: Response) => {
  const data = await getUsers();
  res.json(data);
});

// GET one user (route param)
app.get("/users/:id", async (req: Request, res: Response) => {
  const user = await getUserById(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json(user);
});

// POST new user (request body)
app.post("/users", (req: Request, res: Response) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Name is required" });
  const newUser: User = { id: users.length + 1, name };
  users.push(newUser);
  res.status(201).json(newUser);
});

// DELETE user
app.delete("/users/:id", (req: Request, res: Response) => {
  users = users.filter((u) => u.id !== Number(req.params.id));
  res.status(204).send();
});

// query param: /search?name=ali
app.get("/search", (req: Request, res: Response) => {
  const name = String(req.query.name ?? "").toLowerCase();
  res.json(users.filter((u) => u.name.toLowerCase().includes(name)));
});

// fetch + try/catch
app.get("/todo/:id", async (req: Request, res: Response) => {
  try {
    const todo = await fetchTodo(Number(req.params.id));
    res.json(todo);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch todo" });
  }
});

// fetch several at once with Promise.all
app.get("/todos", async (req: Request, res: Response) => {
  try {
    const todos = await Promise.all([fetchTodo(1), fetchTodo(2), fetchTodo(3)]);
    res.json(todos);
  } catch {
    res.status(500).json({ error: "Failed to fetch todos" });
  }
});

app.listen(3000, () => console.log("Server running on http://localhost:3000"));
