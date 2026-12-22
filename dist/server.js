import app from './app.js';
import { connectToMongoDB } from './config/db.js';
const port = process.env.PORT;
app.listen(port, () => {
    connectToMongoDB();
});
