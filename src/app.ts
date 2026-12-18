import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import 'dotenv/config';
import router from './routes/index.ts';

const app: Express = express();


app.use(express.json());
app.use(cors());

app.use("/api/v1", router);

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});

export default app;