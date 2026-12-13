import pg from 'pg'
const { Pool } = pg

const config = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host:     process.env.DB_HOST     || 'localhost',
      port:     parseInt(process.env.DB_PORT || '5432'),
      database: process.env.DB_NAME     || 'app_db',
      user:     process.env.DB_USER     || 'postgres',
      password: process.env.DB_PASSWORD || '',
    }

if (!config.connectionString && !config.password && !config.user) {
  console.error('\n  ERROR: No database credentials found in .env\n')
  process.exit(1)
}

const pool = new Pool(config)

pool.on('error', (err) => console.error('PostgreSQL pool error:', err.message))

export default pool
