import { NextResponse } from "next/server";
import mysql from "mysql2/promise";

// IMPORTANT: Ensure your environment variables (MYSQL_HOST, MYSQL_USER, etc.) 
// are correctly set in your .env.local file or deployment environment.
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "localhost",
  user: process.env.MYSQL_USER || "cuervo-app",
  password: process.env.MYSQL_PASSWORD || "cuervo-app-password",
  database: process.env.MYSQL_DATABASE || "cuervo_app_db",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

/**
 * Handles GET requests to fetch all records.
 * Uses connection.query (as it works well for SELECT)
 */
export async function GET() {
  const connection = await pool.getConnection();
  try {
    console.log("Attempting to connect and fetch records...");

    const [rows] = await connection.query("SELECT id, name, created_at FROM records ORDER BY id DESC");
    
    // Rows might be a RowDataPacket[], convert to plain array
    return NextResponse.json(Array.isArray(rows) ? rows : []);
  } catch (error) {
    console.error("Database GET Error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ 
      error: `Failed to fetch records: ${errorMessage}` 
    }, { status: 500 });
  } finally {
    connection.release();
  }
}

/**
 * Handles POST requests to insert a new record.
 * FIX: Explicitly inserts a timestamp using NOW() to satisfy NOT NULL constraints.
 * Uses connection.execute for prepared statements (best practice for INSERT).
 */
export async function POST(req: Request) {
  const connection = await pool.getConnection();
  try {
    const body = await req.json();
    const { name } = body;

    // Log the data received to help debug
    console.log("POST request received. Name:", name);

    if (!name || typeof name !== "string" || name.trim() === "") {
      return NextResponse.json({ error: "A valid name is required." }, { status: 400 });
    }

    // --- FIX APPLIED HERE ---
    // Insert 'name' and use NOW() for 'created_at' to prevent NOT NULL errors
    const [result] = await connection.execute(
      "INSERT INTO records (name, created_at) VALUES (?, NOW())",
      [name.trim()]
    );

    const insertedId = (result as mysql.ResultSetHeader).insertId;
    const newRecord = { 
        id: insertedId, 
        name: name.trim(),
        // Note: created_at is not available here, but the frontend will refresh/fetch it.
    };

    return NextResponse.json(newRecord, { status: 201 });
  } catch (error) {
    // Check if the error is related to a missing table or wrong column name
    console.error("Database POST Error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ 
      error: `Failed to create record: ${errorMessage}. Check your MySQL 'records' table schema.` 
    }, { status: 500 });
  } finally {
    connection.release();
  }
}