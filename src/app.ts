import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import 'dotenv/config';
import router from './routes/index.ts';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.ts';

const app: Express = express();

function parseAllowedOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

const configuredOrigins = parseAllowedOrigins(process.env.FRONTEND_URL);
const localDevOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];
const allowedOrigins = new Set(
  configuredOrigins.length > 0
    ? [...configuredOrigins, ...(process.env.NODE_ENV !== "production" ? localDevOrigins : [])]
    : localDevOrigins,
);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser/server-to-server requests (no Origin header), such as
      // health checks or payment gateway callbacks.
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalizedOrigin = origin.replace(/\/+$/, "");
      if (allowedOrigins.has(normalizedOrigin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204,
  }),
);

app.use("/api/v1", router);

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "BloodConnect API is running.",
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
