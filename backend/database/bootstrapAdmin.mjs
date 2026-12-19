/**
 * SAFETYVERSE — Bootstrap Initial Organization & Admin User in PostgreSQL
 * Usage:
 *   $env:DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/safetyverse"
 *   node database/bootstrapAdmin.mjs --org-code ORG01 --org-name "My Plant" --email admin@plant.com --name "Safety Admin" --password "StrongPassword123!"
 */

import pg from 'pg';
import { hashPassword } from '../authentication/auth.mjs';

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const databaseUrl = process.env.DATABASE_URL;
const orgCode = getArg('--org-code', '');
const orgName = getArg('--org-name', '');
const email = getArg('--email', '').toLowerCase();
const fullName = getArg('--name', '');
const password = getArg('--password', '');
const roleCode = getArg('--role', 'org_admin');

if (!databaseUrl || !orgCode || !orgName || !email || !fullName || password.length < 8) {
  console.error('Usage: DATABASE_URL=... node database/bootstrapAdmin.mjs --org-code ORG01 --org-name "Plant" --email admin@example.com --name "Admin" --password "Min8CharsPassword"');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: databaseUrl });
try {
  const roleRes = await pool.query('SELECT id FROM admin_roles WHERE code = $1 LIMIT 1', [roleCode]);
  if (roleRes.rows.length === 0) throw new Error(`Role '${roleCode}' not found. Run 0002_seed_reference_data.sql first.`);

  const orgRes = await pool.query(
    `INSERT INTO organizations (code, name)
     VALUES ($1, $2)
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [orgCode, orgName],
  );
  const orgId = orgRes.rows[0].id;
  const passwordHash = hashPassword(password);

  await pool.query(
    `INSERT INTO users (organization_id, role_id, email, full_name, password_hash)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO UPDATE SET
       full_name = EXCLUDED.full_name,
       password_hash = EXCLUDED.password_hash,
       is_active = TRUE`,
    [orgId, roleRes.rows[0].id, email, fullName, passwordHash],
  );

  console.log(`[OK] Organization '${orgCode}' (${orgId}) and ${roleCode} '${email}' ready in PostgreSQL.`);
} finally {
  await pool.end();
}
