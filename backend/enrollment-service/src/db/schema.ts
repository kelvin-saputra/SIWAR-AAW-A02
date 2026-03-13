import { pgTable, text, timestamp, integer } from "drizzle-orm/pg-core";

export const courses = pgTable("courses", {
  id: text("id").primaryKey(),
  code: text("code").unique().notNull(),
  name: text("name").notNull(),
  credits: integer("credits").default(3).notNull(),
  capacity: integer("capacity").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const enrollments = pgTable("enrollments", {
  id: text("id").primaryKey(),
  messageId: text("message_id").unique().notNull(),
  studentName: text("student_name").notNull(),
  courseCode: text("course_code").notNull(),
  status: text("status").notNull(), // PENDING, CONFIRMED, REJECTED
  reason: text("reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
