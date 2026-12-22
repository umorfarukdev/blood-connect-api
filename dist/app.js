import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import router from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
const app = express();
app.use(express.json());
app.use(cors());
app.use("/api/v1", router);
app.get('/', (req, res) => {
    res.send('Hello World!');
});
app.use(notFoundHandler);
app.use(errorHandler);
export default app;
