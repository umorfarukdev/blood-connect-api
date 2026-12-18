import app from './app.ts';
import { connectToMongoDB } from './config/db.ts';


const port = process.env.PORT;

app.listen(port, () => {
  connectToMongoDB()
});