// src/config/database.config.ts
import { registerAs } from '@nestjs/config';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';

export default registerAs('database', () => ({
    type: 'mysql',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT!, 10) || 3306,
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: ['dist/**/*.entity{.ts,.js}'],
    synchronize: process.env.DB_SYNC === 'true',
    namingStrategy: new SnakeNamingStrategy(),
    // TLS hacia MySQL (recomendado en produccion).
    ssl: process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
        : undefined,
    // Alternativa a TLS: clave publica RSA confiable del servidor (PEM).
    // Ultimo recurso: DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true (vulnerable a MITM sin TLS).
    extra: {
        ...(process.env.DB_SERVER_PUBLIC_KEY
            ? { serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY.replace(/\\n/g, '\n') }
            : {}),
        ...(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
            ? { allowPublicKeyRetrieval: true }
            : {}),
    },
}));