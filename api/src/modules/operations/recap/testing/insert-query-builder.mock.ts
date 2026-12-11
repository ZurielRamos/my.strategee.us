/**
 * Añade a un repositorio falso el createQueryBuilder().insert()...execute() que usan las inserciones
 * en bloque, delegando en su `insert` (así las pruebas siguen verificando `insert`).
 */
export function withInsertQueryBuilder<T extends { insert: (rows: any[]) => any }>(repo: T): T & { createQueryBuilder: () => any } {
    return Object.assign(repo, {
        createQueryBuilder: () => {
            let rows: any[] = [];
            const qb: any = {
                insert: () => qb,
                into: () => qb,
                values: (values: any[]) => { rows = values; return qb; },
                updateEntity: () => qb,
                callListeners: () => qb,
                execute: async () => repo.insert(rows),
            };
            return qb;
        },
    });
}
