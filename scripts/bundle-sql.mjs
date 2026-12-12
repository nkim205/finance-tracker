// Concatenates supabase/migrations/*.sql into supabase/all.sql
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const dir = 'supabase/migrations'
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
const out = files.map((f) => `-- ===== ${f} =====\n${readFileSync(`${dir}/${f}`, 'utf8').trim()}\n`).join('\n')
writeFileSync('supabase/all.sql', out)
console.log(`Bundled ${files.length} migrations into supabase/all.sql`)
