/**
 * ============================================================
 *  EXPRESS + TYPESCRIPT 101: a guided tour in one file
 * ============================================================
 *
 *  Setup (from the project folder):
 *    npm install                 # installs everything in package.json
 *    npm run dev                 # runs src/server.ts directly, restarts on save
 *
 *  For production:
 *    npm run build               # compiles TypeScript -> JavaScript in dist/
 *    npm start                   # runs the compiled dist/server.js
 *
 *  KEY IDEA: TypeScript only exists at development time. It checks
 *  your code for mistakes, then gets compiled to plain JavaScript.
 *  Node (and Express) never see the types.
 *
 *  Express idea: an app is a PIPELINE. Every request flows top to
 *  bottom through middleware and routes, in the ORDER you register
 *  them, until something sends a response.
 * ============================================================
 */

// `import` instead of `require`. We also import TYPES from express.
// Request/Response/NextFunction describe the objects every handler gets.
import express, {
  Request,
  Response,
  NextFunction,
  RequestHandler,
  ErrorRequestHandler,
  Router,
} from 'express';
import path from 'path';

const app = express();

// process.env values are always `string | undefined`, so convert to number.
const PORT: number = Number(process.env.PORT) || 3000;


/* ------------------------------------------------------------
 * 0. TYPES FOR OUR DATA
 * ------------------------------------------------------------
 * Interfaces describe the shape of an object. TypeScript will
 * yell at you if you forget a field or use the wrong type.
 */
interface User {
  id: number;
  name: string;
  email: string;
}

// What a client sends to CREATE a user (no id, the server makes it).
// `Omit<User, 'id'>` = "User, but without the id field".
type CreateUserBody = Omit<User, 'id'>;

// What a client sends to UPDATE a user: every field optional.
// `Partial<T>` makes all fields of T optional.
type UpdateUserBody = Partial<CreateUserBody>;

// Shape of route params. Params are ALWAYS strings in the URL.
interface IdParams {
  id: string;
}

// A consistent error response shape for the whole API.
interface ErrorResponse {
  error: string;
}


/* ------------------------------------------------------------
 * 1. EXTENDING `req` WITH YOUR OWN PROPERTIES
 * ------------------------------------------------------------
 * If middleware adds `req.requestTime`, TypeScript won't know it
 * exists. "Declaration merging" adds it to Express's Request type.
 * (In bigger projects, put this in src/types/express.d.ts.)
 */
declare global {
  namespace Express {
    interface Request {
      requestTime?: string;
    }
  }
}


/* ------------------------------------------------------------
 * 2. BUILT-IN MIDDLEWARE
 * ------------------------------------------------------------
 * Middleware = a function that runs BEFORE your route handler.
 * It can read/modify req and res, end the request, or call
 * next() to pass control along.
 */

// Parse JSON bodies (Content-Type: application/json) into req.body.
app.use(express.json());

// Parse HTML form submissions (application/x-www-form-urlencoded).
app.use(express.urlencoded({ extended: true }));

// Serve files from ./public as-is: public/logo.png -> /logo.png
app.use(express.static(path.join(__dirname, '..', 'public')));


/* ------------------------------------------------------------
 * 3. CUSTOM MIDDLEWARE (typed)
 * ------------------------------------------------------------
 * Typing the parameters gives you autocomplete on req/res.
 */
function logger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  // 'finish' fires once the response is sent.
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`);
  });

  next(); // forget this and the request hangs forever
}
app.use(logger);

// Alternative: the `RequestHandler` type covers all three parameters at once.
const addRequestTime: RequestHandler = (req, res, next) => {
  req.requestTime = new Date().toISOString(); // allowed thanks to section 1
  next();
};
app.use(addRequestTime);


/* ------------------------------------------------------------
 * 4. BASIC ROUTES
 * ------------------------------------------------------------
 * app.METHOD(path, handler) where METHOD is get, post, put,
 * patch, delete, ...
 * When you pass an inline arrow function, TypeScript infers
 * req/res types automatically, so no annotations needed.
 */

// curl http://localhost:3000/
app.get('/', (req, res) => {
  res.send('<h1>Hello Express + TypeScript!</h1><p>Try /api/users</p>');
});

// curl http://localhost:3000/time
app.get('/time', (req, res) => {
  res.json({ now: req.requestTime });
});


/* ------------------------------------------------------------
 * 5. PARAMS, QUERY STRINGS, HEADERS
 * ------------------------------------------------------------
 * Request is GENERIC: Request<Params, ResBody, ReqBody, Query>.
 * Fill in the slots you care about; use `{}` for ones you don't.
 */

// Route params. TypeScript infers { name: string } from the path!
// curl http://localhost:3000/hello/Ada
app.get('/hello/:name', (req, res) => {
  res.send(`Hello, ${req.params.name}!`);
});

// Query strings: describe them with an interface.
// They arrive as strings (or missing), so mark them optional.
interface SearchQuery {
  q?: string;
  page?: string;
}

// curl "http://localhost:3000/search?q=express&page=2"
app.get('/search', (req: Request<{}, {}, {}, SearchQuery>, res: Response) => {
  const q = req.query.q ?? '';
  const page = parseInt(req.query.page ?? '1', 10) || 1; // string -> number
  res.json({ searchingFor: q, page });
});

// Headers: req.get() returns `string | undefined`.
// curl -H "User-Agent: my-test" http://localhost:3000/whoami
app.get('/whoami', (req, res) => {
  res.json({ ip: req.ip, userAgent: req.get('User-Agent') ?? 'unknown' });
});


/* ------------------------------------------------------------
 * 6. A TYPED CRUD API (in memory)
 * ------------------------------------------------------------
 * A real app would use a database; an array shows the patterns.
 *
 * TIP: in handlers, send the response and then `return;` on its
 * own line rather than `return res.json(...)`. Handlers are typed
 * to return void, and returning the Response object can trigger
 * a type error.
 */

let users: User[] = [
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com' },
  { id: 2, name: 'Alan Turing', email: 'alan@example.com' },
];
let nextId = 3;

// READ all
// curl http://localhost:3000/api/users
// Response<User[]> means res.json() MUST receive a User array.
app.get('/api/users', (req: Request, res: Response<User[]>) => {
  res.json(users);
});

// READ one
// curl http://localhost:3000/api/users/1
app.get(
  '/api/users/:id',
  (req: Request<IdParams>, res: Response<User | ErrorResponse>) => {
    const id = Number(req.params.id);
    const user = users.find(u => u.id === id); // type: User | undefined

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    // TypeScript now knows `user` is a User ("type narrowing").
    res.json(user);
  }
);

// CREATE
// curl -X POST -H "Content-Type: application/json" \
//      -d '{"name":"Grace Hopper","email":"grace@example.com"}' \
//      http://localhost:3000/api/users
app.post(
  '/api/users',
  // Request<Params, ResBody, ReqBody>: the 3rd slot types req.body.
  (req: Request<{}, User | ErrorResponse, CreateUserBody>, res: Response<User | ErrorResponse>) => {
    const { name, email } = req.body;

    // IMPORTANT: types are NOT runtime validation! The client can
    // send anything. TypeScript trusts that the body matches
    // CreateUserBody, so you still have to check it yourself.
    // (Libraries like `zod` do both: validate AND give you types.)
    if (typeof name !== 'string' || typeof email !== 'string') {
      res.status(400).json({ error: 'name and email are required strings' });
      return;
    }

    const newUser: User = { id: nextId++, name, email };
    users.push(newUser);
    res.status(201).json(newUser); // 201 Created
  }
);

// UPDATE (partial)
// curl -X PATCH -H "Content-Type: application/json" \
//      -d '{"name":"Ada King"}' http://localhost:3000/api/users/1
app.patch(
  '/api/users/:id',
  (req: Request<IdParams, User | ErrorResponse, UpdateUserBody>, res: Response<User | ErrorResponse>) => {
    const user = users.find(u => u.id === Number(req.params.id));
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (req.body.name !== undefined) user.name = req.body.name;
    if (req.body.email !== undefined) user.email = req.body.email;
    res.json(user);
  }
);

// DELETE
// curl -X DELETE http://localhost:3000/api/users/2
app.delete('/api/users/:id', (req: Request<IdParams>, res: Response) => {
  const before = users.length;
  users = users.filter(u => u.id !== Number(req.params.id));

  if (users.length === before) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.sendStatus(204); // No Content
});


/* ------------------------------------------------------------
 * 7. ROUTERS: organizing routes into modules
 * ------------------------------------------------------------
 * In a real project: src/routes/products.ts ending with
 * `export default router;` and here `import productsRouter from './routes/products';`
 */
interface Product {
  id: number;
  name: string;
  price: number;
}

const productsRouter: Router = express.Router();

// Middleware that applies ONLY to this router.
productsRouter.use((req, res, next) => {
  console.log('  [products router] hit');
  next();
});

// Paths are RELATIVE to the mount point -> GET /api/products
productsRouter.get('/', (req, res: Response<Product[]>) => {
  res.json([{ id: 1, name: 'Keyboard', price: 49 }]);
});

// -> GET /api/products/:id
productsRouter.get('/:id', (req: Request<IdParams>, res: Response<Product>) => {
  res.json({ id: Number(req.params.id), name: 'Keyboard', price: 49 });
});

app.use('/api/products', productsRouter);


/* ------------------------------------------------------------
 * 8. ROUTE-SPECIFIC MIDDLEWARE (e.g. auth)
 * ------------------------------------------------------------ */
const requireApiKey: RequestHandler = (req, res, next) => {
  // Toy example. Real apps use JWT, sessions, OAuth, etc.
  if (req.get('x-api-key') !== 'secret123') {
    res.status(401).json({ error: 'Missing or invalid API key' });
    return;
  }
  next();
};

// curl http://localhost:3000/admin                           -> 401
// curl -H "x-api-key: secret123" http://localhost:3000/admin -> 200
app.get('/admin', requireApiKey, (req, res) => {
  res.json({ message: 'Welcome, admin!' });
});


/* ------------------------------------------------------------
 * 9. CHAINING ROUTES FOR THE SAME PATH
 * ------------------------------------------------------------ */
interface Settings {
  theme: 'light' | 'dark'; // a "union of literals": only these two strings are allowed
}

let settings: Settings = { theme: 'dark' };

app.route('/settings')
  .get((req, res: Response<Settings>) => {
    res.json(settings);
  })
  .put((req: Request<{}, Settings | ErrorResponse, Settings>, res: Response<Settings | ErrorResponse>) => {
    if (req.body.theme !== 'light' && req.body.theme !== 'dark') {
      res.status(400).json({ error: "theme must be 'light' or 'dark'" });
      return;
    }
    settings = { theme: req.body.theme };
    res.json(settings);
  });


/* ------------------------------------------------------------
 * 10. OTHER RESPONSE TYPES
 * ------------------------------------------------------------ */

// Redirect: curl -i http://localhost:3000/old-page
app.get('/old-page', (req, res) => {
  res.redirect(301, '/'); // 301 permanent, 302 temporary (default)
});

// Custom header + status
app.get('/teapot', (req, res) => {
  res.set('X-Custom-Header', 'hello').status(418).send("I'm a teapot");
});

// File download
app.get('/download', (req, res) => {
  res.download(__filename, 'express-ts-101.ts');
});


/* ------------------------------------------------------------
 * 11. CUSTOM ERRORS, ASYNC HANDLERS
 * ------------------------------------------------------------ */

// A custom error class that carries an HTTP status code.
class HttpError extends Error {
  constructor(public status: number, message: string) {
    // `public status` in the constructor creates and assigns this.status.
    super(message);
    this.name = 'HttpError';
  }
}

// A fake async "database call" that returns a typed Promise.
function fakeDb(shouldFail: boolean): Promise<{ ok: boolean }> {
  return new Promise((resolve, reject) =>
    setTimeout(
      () => (shouldFail ? reject(new HttpError(503, 'Database unavailable')) : resolve({ ok: true })),
      100
    )
  );
}

// Express 5 sends rejected promises from async handlers to the
// error handler automatically. Express 4 does not, so we use
// try/catch + next(err), which works in both.
// curl http://localhost:3000/async
// curl "http://localhost:3000/async?fail=1"
app.get('/async', async (req: Request<{}, {}, {}, { fail?: string }>, res: Response, next: NextFunction) => {
  try {
    const data = await fakeDb(req.query.fail === '1');
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Throwing synchronously also reaches the error handler.
// curl http://localhost:3000/forbidden
app.get('/forbidden', () => {
  throw new HttpError(403, 'You shall not pass');
});


/* ------------------------------------------------------------
 * 12. 404 HANDLER (after all routes)
 * ------------------------------------------------------------ */
app.use((req: Request, res: Response<ErrorResponse>) => {
  res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
});


/* ------------------------------------------------------------
 * 13. ERROR HANDLER (LAST, with FOUR parameters)
 * ------------------------------------------------------------
 * The 4-parameter signature is how Express recognizes an error
 * handler, so keep `next` even if unused.
 *
 * `err` is typed `any` by Express, because anything can be thrown.
 * Check what it actually is with `instanceof` before using it.
 */
const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (err instanceof HttpError) {
    // TypeScript now knows err.status exists.
    res.status(err.status).json({ error: err.message });
    return;
  }

  console.error('Unexpected error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
};
app.use(errorHandler);


/* ------------------------------------------------------------
 * 14. START THE SERVER
 * ------------------------------------------------------------ */
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});


/*
 * ============================================================
 *  CHEAT SHEET
 * ============================================================
 *  TYPES FROM EXPRESS
 *    Request<Params, ResBody, ReqBody, Query>
 *    Response<ResBody>
 *    NextFunction
 *    RequestHandler        -> (req, res, next) all typed at once
 *    ErrorRequestHandler   -> (err, req, res, next)
 *    Router
 *
 *  USEFUL TS UTILITY TYPES
 *    Partial<T>      all fields optional        (PATCH bodies)
 *    Omit<T, 'k'>    T without field k          (create bodies)
 *    Pick<T, 'k'>    T with only field k
 *    'a' | 'b'       only these exact values
 *
 *  REQUEST DATA
 *    req.params  -> /users/:id        -> { id: '5' }  (always strings)
 *    req.query   -> /search?q=hi      -> { q: 'hi' }  (strings, may be missing)
 *    req.body    -> JSON/form payload  (needs express.json/urlencoded)
 *    req.get(h)  -> header value or undefined
 *
 *  RESPONSES
 *    res.send(), res.json(), res.status(code), res.sendStatus(code),
 *    res.redirect(url), res.set(h, v), res.download(path)
 *
 *  ORDER MATTERS
 *    body parsers -> your middleware -> routes -> 404 -> error handler
 *
 *  REMEMBER
 *    - Types are compile-time only. ALWAYS validate req.body at runtime
 *      (manually, or with zod / joi / class-validator).
 *    - Send the response, then `return;`, rather than `return res.json()`.
 *
 *  NEXT STEPS
 *    - zod      runtime validation that also produces TS types
 *    - cors     allow browser calls from other origins
 *    - helmet   security headers
 *    - dotenv   load config from a .env file
 *    - Split into src/routes/, src/middleware/, src/types/
 *    - A real DB: Prisma or Drizzle (both have great TS support)
 * ============================================================
 */
