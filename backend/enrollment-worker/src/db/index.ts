import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import dotenv from 'dotenv';
dotenv.config();

const queryClient = postgres(process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/academic');
export const db = drizzle(queryClient, { schema });
