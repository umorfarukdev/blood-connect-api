import { MongoClient } from 'mongodb';
import "dotenv/config";
export declare const client: MongoClient;
export declare function connectToMongoDB(): Promise<MongoClient>;
export declare const db: import("mongodb").Db;
export declare function disconnectFromMongoDB(): Promise<void>;
