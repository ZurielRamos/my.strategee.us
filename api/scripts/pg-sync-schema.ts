// Crea el esquema PostgreSQL a partir de las entidades. Uso: PG_* en el entorno.
import 'reflect-metadata';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';

(async () => {
  const ds = new DataSource({
    type: 'postgres',
    host: process.env.PG_HOST, port: 5432,
    username: process.env.PG_USER, password: process.env.PG_PASSWORD, database: process.env.PG_DATABASE,
    entities: [path.resolve(__dirname, '../src/**/*.entity.ts')],
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false,
  });
  await ds.initialize();
  await ds.synchronize();
  const [{ n }] = await ds.query(`select count(*)::int n from information_schema.tables where table_schema='public'`);
  console.log('tablas creadas:', n);
  await ds.destroy();
})().catch((e) => { console.error(e); process.exit(1); });
