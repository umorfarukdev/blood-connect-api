import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import 'dotenv/config';
import router from './routes/index.ts';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.ts';

const app: Express = express();

const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  cors({
    origin: frontendUrl,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use("/api/v1", router);

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
